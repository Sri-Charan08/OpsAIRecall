"""Incident Management, Log Upload, AI Analysis, Feedback, and Resolution API routes."""

from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.agents.incident_agent import incident_agent
from app.database import get_db
from app.models.incident import Incident
from app.schemas.incident import (
    AnalysisOut,
    AnalyzeRequest,
    FeedbackCreate,
    FeedbackOut,
    IncidentCreate,
    IncidentDetailOut,
    IncidentSummaryOut,
    IncidentUpdate,
    ResolutionOut,
    ResolveRequest,
    SeverityLevel,
)
from app.utils.security import record_audit_event, sanitize_text, validate_and_read_log_file

router = APIRouter(prefix="/api/incidents", tags=["Incidents"])


def _get_incident_or_404(db: Session, incident_id: str) -> Incident:
    incident = (
        db.query(Incident)
        .options(
            joinedload(Incident.analyses),
            joinedload(Incident.resolutions),
            joinedload(Incident.feedbacks),
            joinedload(Incident.activity_logs),
        )
        .filter(Incident.id == incident_id)
        .first()
    )
    if not incident:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Incident '{incident_id}' not found.")
    return incident


def _to_summary(inc: Incident) -> IncidentSummaryOut:
    latest_analysis = inc.analyses[0] if inc.analyses else None
    has_verified = any(r.verified for r in inc.resolutions)
    return IncidentSummaryOut(
        id=inc.id,
        title=inc.title,
        description=inc.description,
        service=inc.service,
        environment=inc.environment,
        severity=inc.severity,
        status=inc.status,
        error_signature=inc.error_signature,
        is_synthetic=inc.is_synthetic,
        created_at=inc.created_at,
        updated_at=inc.updated_at,
        latest_confidence=latest_analysis.confidence if latest_analysis else None,
        has_verified_resolution=has_verified,
        used_memory=latest_analysis.used_memory if latest_analysis else None,
    )


@router.post("", status_code=status.HTTP_201_CREATED)
def create_incident(payload: IncidentCreate, db: Session = Depends(get_db)):
    """Create a new incident from JSON payload, parse logs, and optionally run AI + Hindsight analysis."""
    incident, analysis, analysis_error = incident_agent.create_incident(db, payload)
    full_incident = _get_incident_or_404(db, incident.id)
    return {
        "incident": IncidentDetailOut.model_validate(full_incident),
        "analysis": AnalysisOut.model_validate(analysis) if analysis else None,
        "analysis_error": analysis_error,
    }


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def create_incident_from_file(
    title: str = Form(..., min_length=3, max_length=255),
    service: str = Form(..., min_length=2, max_length=120),
    environment: str = Form("production"),
    severity: SeverityLevel = Form("High"),
    description: str = Form(""),
    auto_analyze: bool = Form(True),
    use_memory: bool = Form(True),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """Create an incident by uploading a validated .log or .txt file."""
    raw_log = await validate_and_read_log_file(file)
    payload = IncidentCreate(
        title=title,
        description=description,
        service=service,
        environment=environment,
        severity=severity,
        raw_log=raw_log,
        is_synthetic=False,
        auto_analyze=auto_analyze,
        use_memory=use_memory,
    )
    incident, analysis, analysis_error = incident_agent.create_incident(db, payload, actor="developer-upload")
    full_incident = _get_incident_or_404(db, incident.id)
    return {
        "incident": IncidentDetailOut.model_validate(full_incident),
        "analysis": AnalysisOut.model_validate(analysis) if analysis else None,
        "analysis_error": analysis_error,
        "uploaded_filename": file.filename,
    }


@router.get("")
def list_incidents(
    q: Optional[str] = Query(default=None, max_length=200),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    severity: Optional[str] = Query(default=None),
    service: Optional[str] = Query(default=None),
    environment: Optional[str] = Query(default=None),
    is_synthetic: Optional[bool] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    """List incidents with filtering, search, and pagination."""
    query = db.query(Incident).options(joinedload(Incident.analyses), joinedload(Incident.resolutions))

    if q:
        like_q = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Incident.id.ilike(like_q),
                Incident.title.ilike(like_q),
                Incident.description.ilike(like_q),
                Incident.service.ilike(like_q),
                Incident.error_signature.ilike(like_q),
            )
        )
    if status_filter:
        query = query.filter(Incident.status == status_filter)
    if severity:
        query = query.filter(Incident.severity == severity)
    if service:
        query = query.filter(Incident.service == service)
    if environment:
        query = query.filter(Incident.environment == environment)
    if is_synthetic is not None:
        query = query.filter(Incident.is_synthetic == is_synthetic)

    total = query.count()
    items = query.order_by(Incident.created_at.desc()).offset(offset).limit(limit).all()

    return {
        "items": [_to_summary(inc) for inc in items],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/{incident_id}", response_model=IncidentDetailOut)
def get_incident(incident_id: str, db: Session = Depends(get_db)):
    """Get full details for a single incident including raw/sanitized logs, analyses, resolutions, and timeline."""
    return _get_incident_or_404(db, incident_id)


@router.put("/{incident_id}", response_model=IncidentDetailOut)
def update_incident(incident_id: str, payload: IncidentUpdate, db: Session = Depends(get_db)):
    """Update incident metadata or workflow status."""
    incident = _get_incident_or_404(db, incident_id)
    changes = []
    if payload.title is not None:
        incident.title = sanitize_text(payload.title, 255)
        changes.append("title")
    if payload.description is not None:
        incident.description = sanitize_text(payload.description, 5000)
        changes.append("description")
    if payload.service is not None:
        incident.service = sanitize_text(payload.service, 120)
        changes.append("service")
    if payload.environment is not None:
        incident.environment = sanitize_text(payload.environment, 64)
        changes.append("environment")
    if payload.severity is not None:
        incident.severity = payload.severity
        changes.append(f"severity={payload.severity}")
    if payload.status is not None:
        incident.status = payload.status
        changes.append(f"status={payload.status}")

    if changes:
        record_audit_event(
            db,
            action="INCIDENT_UPDATED",
            details=f"Updated {incident.id}: {', '.join(changes)}.",
            incident_id=incident.id,
            actor="developer",
        )
    db.commit()
    return _get_incident_or_404(db, incident_id)


@router.post("/{incident_id}/analyze")
def analyze_incident(
    incident_id: str,
    payload: AnalyzeRequest = AnalyzeRequest(),
    db: Session = Depends(get_db),
):
    """Run AI diagnosis on an incident with Hindsight memory enabled (default) or disabled (baseline comparison)."""
    incident = _get_incident_or_404(db, incident_id)
    try:
        analysis = incident_agent.analyze_incident(db, incident, use_memory=payload.use_memory)
        db.commit()
        db.refresh(analysis)
        return {
            "incident_id": incident.id,
            "used_memory": payload.use_memory,
            "analysis": AnalysisOut.model_validate(analysis),
        }
    except RuntimeError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"AI analysis failed: {exc}",
        ) from exc


@router.get("/{incident_id}/similar")
def get_similar_incidents(incident_id: str, db: Session = Depends(get_db)):
    """Query Hindsight RECALL for historically similar incidents and verified solutions."""
    incident = _get_incident_or_404(db, incident_id)
    recall_resp = incident_agent.recall_similar_for_incident(incident)
    return {
        "incident_id": incident.id,
        "configured": recall_resp.get("configured", False),
        "success": recall_resp.get("success", False),
        "bank_id": recall_resp.get("bank_id"),
        "query": recall_resp.get("query"),
        "matches": recall_resp.get("results", []),
        "error": recall_resp.get("error"),
    }


@router.post("/{incident_id}/feedback")
def submit_feedback(incident_id: str, payload: FeedbackCreate, db: Session = Depends(get_db)):
    """Submit developer feedback (solution_worked, solution_failed, corrected_solution) and update Hindsight."""
    incident = _get_incident_or_404(db, incident_id)
    try:
        result = incident_agent.submit_feedback(db, incident, payload)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return {
        "incident_id": incident.id,
        "status": incident.status,
        "feedback": FeedbackOut.model_validate(result["feedback"]),
        "resolution": ResolutionOut.model_validate(result["resolution"]) if result["resolution"] else None,
        "hindsight_retain": result["hindsight_retain"],
    }


@router.post("/{incident_id}/resolve")
def resolve_incident(incident_id: str, payload: ResolveRequest, db: Session = Depends(get_db)):
    """Confirm actual root cause and resolution, mark incident Resolved, and retain in Hindsight."""
    incident = _get_incident_or_404(db, incident_id)
    result = incident_agent.resolve_incident(db, incident, payload)
    return {
        "incident_id": incident.id,
        "status": incident.status,
        "resolution": ResolutionOut.model_validate(result["resolution"]),
        "hindsight_retain": result["hindsight_retain"],
    }
