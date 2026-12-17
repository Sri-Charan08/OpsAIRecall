"""Hindsight Memory Engine API routes: RETAIN, RECALL, REFLECT, and History."""

from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.incident import ActivityLog, Incident, Resolution
from app.schemas.incident import (
    MemoryOperationResponse,
    MemoryRecallRequest,
    MemoryReflectRequest,
    MemoryRetainRequest,
)
from app.services.hindsight_service import hindsight_service
from app.utils.security import record_audit_event

router = APIRouter(prefix="/api/memory", tags=["Hindsight Memory"])


@router.post("/retain", response_model=MemoryOperationResponse)
def retain_memory(payload: MemoryRetainRequest, db: Session = Depends(get_db)):
    """Explicitly retain a verified engineering lesson or incident record in Hindsight."""
    doc_id = payload.incident_id or payload.metadata.get("incident_id")
    result = hindsight_service.retain(
        content=payload.content,
        context=payload.context,
        document_id=doc_id,
        tags=payload.tags,
        metadata=payload.metadata,
    )
    record_audit_event(
        db,
        action="MEMORY_RETAIN_API",
        details=f"Hindsight retain success={result.get('success')} doc={doc_id or 'custom'}",
        incident_id=payload.incident_id if payload.incident_id else None,
        actor="developer",
    )
    db.commit()
    return MemoryOperationResponse(
        success=bool(result.get("success")),
        configured=bool(result.get("configured")),
        bank_id=hindsight_service.bank_id,
        data=result,
        error=result.get("error"),
    )


@router.post("/recall", response_model=MemoryOperationResponse)
def recall_memory(payload: MemoryRecallRequest):
    """Query Hindsight RECALL for semantically and structurally similar incident memories."""
    result = hindsight_service.recall(
        query=payload.query,
        max_tokens=payload.limit_tokens,
        budget=payload.budget,
        tags=payload.tags,
    )
    return MemoryOperationResponse(
        success=bool(result.get("success")),
        configured=bool(result.get("configured")),
        bank_id=hindsight_service.bank_id,
        data={
            "results": result.get("results", []),
            "count": result.get("count", 0),
        },
        error=result.get("error"),
    )


@router.post("/reflect", response_model=MemoryOperationResponse)
def reflect_memory(payload: MemoryReflectRequest, db: Session = Depends(get_db)):
    """Trigger Hindsight REFLECT to synthesize recurring root causes and engineering lessons."""
    result = hindsight_service.reflect(
        query=payload.query,
        context=payload.context,
        budget=payload.budget,
    )
    if result.get("success"):
        record_audit_event(
            db,
            action="HINDSIGHT_REFLECT",
            details=f"Generated Hindsight reflection for query: {payload.query[:160]}",
            actor="incident-agent",
        )
        db.commit()
    return MemoryOperationResponse(
        success=bool(result.get("success")),
        configured=bool(result.get("configured")),
        bank_id=hindsight_service.bank_id,
        data={
            "text": result.get("text", ""),
            "based_on": result.get("based_on", []),
            "structured_output": result.get("structured_output"),
        },
        error=result.get("error"),
    )


@router.get("/history")
def get_memory_history(
    q: Optional[str] = Query(default=None, max_length=200),
    memory_type: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    """Return live Hindsight bank units alongside local learning timeline events."""
    bank_status = hindsight_service.health_check()
    memories = hindsight_service.list_memories(
        limit=limit,
        offset=offset,
        q=q,
        memory_type=memory_type,
    )

    learning_events = (
        db.query(ActivityLog)
        .filter(
            ActivityLog.action.in_(
                [
                    "INCIDENT_CREATED",
                    "HINDSIGHT_RECALL",
                    "AI_ANALYSIS_COMPLETED",
                    "FEEDBACK_SOLUTION_WORKED",
                    "FEEDBACK_SOLUTION_FAILED",
                    "FEEDBACK_CORRECTED_SOLUTION",
                    "INCIDENT_RESOLVED",
                    "HINDSIGHT_REFLECT",
                    "MEMORY_RETAIN_API",
                ]
            )
        )
        .order_by(ActivityLog.timestamp.desc())
        .limit(80)
        .all()
    )

    incidents_progression = (
        db.query(Incident)
        .options(
            joinedload(Incident.analyses),
            joinedload(Incident.resolutions),
            joinedload(Incident.feedbacks),
        )
        .order_by(Incident.created_at.asc())
        .limit(50)
        .all()
    )

    timeline = []
    for inc in incidents_progression:
        latest_analysis = inc.analyses[0] if inc.analyses else None
        latest_resolution = inc.resolutions[0] if inc.resolutions else None
        timeline.append(
            {
                "incident_id": inc.id,
                "title": inc.title,
                "service": inc.service,
                "environment": inc.environment,
                "severity": inc.severity,
                "status": inc.status,
                "error_signature": inc.error_signature,
                "is_synthetic": inc.is_synthetic,
                "created_at": inc.created_at.isoformat(),
                "used_memory": latest_analysis.used_memory if latest_analysis else False,
                "recalled_count": len(latest_analysis.recalled_memories) if latest_analysis else 0,
                "recalled_memories": latest_analysis.recalled_memories if latest_analysis else [],
                "memory_comparison": latest_analysis.memory_comparison if latest_analysis else "",
                "confidence": latest_analysis.confidence if latest_analysis else None,
                "verified_resolution": (
                    {
                        "actual_root_cause": latest_resolution.actual_root_cause,
                        "solution": latest_resolution.solution,
                        "outcome": latest_resolution.outcome,
                        "verified": latest_resolution.verified,
                        "retained_in_hindsight": latest_resolution.retained_in_hindsight,
                        "resolved_at": latest_resolution.resolved_at.isoformat(),
                    }
                    if latest_resolution
                    else None
                ),
            }
        )

    retained_count = db.query(Resolution).filter(Resolution.retained_in_hindsight.is_(True)).count()

    return {
        "bank_status": bank_status,
        "hindsight_memories": memories,
        "retained_resolutions_count": retained_count,
        "learning_timeline": timeline,
        "activity_events": [
            {
                "id": e.id,
                "incident_id": e.incident_id,
                "action": e.action,
                "details": e.details,
                "actor": e.actor,
                "timestamp": e.timestamp.isoformat(),
            }
            for e in learning_events
        ],
    }
