"""Main Incident Response Agent orchestrating log parsing, Hindsight memory, and Groq LLM analysis."""

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.config import settings
from app.models.incident import ActivityLog, Analysis, Feedback, Incident, Resolution
from app.schemas.incident import FeedbackCreate, IncidentCreate, ResolveRequest
from app.services.hindsight_service import hindsight_service
from app.services.llm_analyzer import llm_analyzer
from app.services.log_parser import parse_logs
from app.utils.security import record_audit_event, sanitize_text

logger = logging.getLogger("opsrecall.agent")


class IncidentAgent:
    """Orchestrates the 12-step incident analysis, memory recall, feedback, and learning lifecycle."""

    @staticmethod
    def generate_incident_id(db: Session) -> str:
        """Generate sequential unique ID like INC-2026-0001."""
        year = datetime.now(timezone.utc).year
        prefix = f"INC-{year}-"
        existing = (
            db.query(Incident.id)
            .filter(Incident.id.like(f"{prefix}%"))
            .order_by(Incident.id.desc())
            .first()
        )
        next_num = 1
        if existing and existing[0]:
            try:
                next_num = int(existing[0].split("-")[-1]) + 1
            except ValueError:
                next_num = db.query(Incident).count() + 1
        return f"{prefix}{next_num:04d}"

    def create_incident(
        self,
        db: Session,
        payload: IncidentCreate,
        actor: str = "developer",
    ) -> Tuple[Incident, Optional[Analysis], Optional[str]]:
        """Create and persist an incident, parse logs, and optionally run AI + Hindsight analysis."""
        incident_id = self.generate_incident_id(db)
        parsed = parse_logs(payload.raw_log, fallback_service=payload.service)
        sanitized_log = parsed.get("sanitized_log", "")
        error_signature = parsed.get("error_signature", "unclassified_runtime_error")

        incident = Incident(
            id=incident_id,
            tenant_id=settings.DEFAULT_TENANT_ID,
            title=sanitize_text(payload.title, max_length=255),
            description=sanitize_text(payload.description, max_length=5000),
            service=sanitize_text(payload.service, max_length=120),
            environment=sanitize_text(payload.environment, max_length=64),
            severity=payload.severity,
            status="New",
            error_signature=error_signature,
            raw_log=payload.raw_log,
            sanitized_log=sanitized_log,
            parsed_summary={k: v for k, v in parsed.items() if k != "sanitized_log"},
            is_synthetic=payload.is_synthetic,
        )
        db.add(incident)
        db.flush()

        redactions = parsed.get("redactions_applied", 0)
        record_audit_event(
            db,
            action="INCIDENT_CREATED",
            details=(
                f"Created {incident.id} ({incident.service}/{incident.environment}, severity={incident.severity}). "
                f"Log lines={parsed.get('line_count', 0)}, credentials redacted={redactions}."
            ),
            incident_id=incident.id,
            actor=actor,
        )

        analysis: Optional[Analysis] = None
        analysis_error: Optional[str] = None
        if payload.auto_analyze:
            try:
                analysis = self.analyze_incident(db, incident, use_memory=payload.use_memory, actor=actor)
            except Exception as exc:
                analysis_error = str(exc)
                logger.warning("Auto-analysis deferred for %s: %s", incident.id, analysis_error)
                record_audit_event(
                    db,
                    action="ANALYSIS_DEFERRED",
                    details=f"AI analysis could not complete automatically: {analysis_error}",
                    incident_id=incident.id,
                    actor="system",
                )

        db.commit()
        db.refresh(incident)
        if analysis:
            db.refresh(analysis)
        return incident, analysis, analysis_error

    def build_recall_query(self, incident: Incident) -> str:
        """Construct a rich semantic + keyword query for Hindsight RECALL."""
        parsed = incident.parsed_summary or {}
        exceptions = ", ".join(parsed.get("exceptions", [])[:5])
        techs = ", ".join(parsed.get("detected_technologies", [])[:4])
        parts = [
            f"Service: {incident.service}",
            f"Environment: {incident.environment}",
            f"Error signature: {incident.error_signature}",
            f"Title: {incident.title}",
        ]
        if exceptions:
            parts.append(f"Exceptions: {exceptions}")
        if techs:
            parts.append(f"Technologies: {techs}")
        if incident.description:
            parts.append(f"Description: {incident.description[:300]}")
        key_lines = parsed.get("key_error_lines", [])[:3]
        if key_lines:
            parts.append("Log errors: " + " | ".join(key_lines))
        return "\n".join(parts)

    def recall_similar_for_incident(self, incident: Incident) -> Dict[str, Any]:
        """Step 5 & 6: Call Hindsight RECALL for related historical incidents."""
        query = self.build_recall_query(incident)
        recall_resp = hindsight_service.recall(query=query, max_tokens=4096, budget="mid")
        # Exclude the current incident itself if already stored in Hindsight
        filtered = [
            item
            for item in recall_resp.get("results", [])
            if item.get("document_id") != incident.id
            and f"INCIDENT_ID: {incident.id}" not in (item.get("text") or "")
        ]
        recall_resp["results"] = filtered
        recall_resp["count"] = len(filtered)
        recall_resp["query"] = query
        return recall_resp

    def analyze_incident(
        self,
        db: Session,
        incident: Incident,
        use_memory: bool = True,
        actor: str = "incident-agent",
    ) -> Analysis:
        """Steps 3-9: Parse logs, optionally recall Hindsight memory, run Groq LLM analysis, persist Analysis."""
        parsed = incident.parsed_summary or parse_logs(incident.raw_log, fallback_service=incident.service)
        if not incident.sanitized_log and incident.raw_log:
            incident.sanitized_log = parsed.get("sanitized_log", "")

        recalled_memories: List[Dict[str, Any]] = []
        recall_note = ""
        if use_memory:
            recall_resp = self.recall_similar_for_incident(incident)
            if recall_resp.get("success"):
                recalled_memories = recall_resp.get("results", [])
                record_audit_event(
                    db,
                    action="HINDSIGHT_RECALL",
                    details=f"Recalled {len(recalled_memories)} historical memory item(s) for {incident.id}.",
                    incident_id=incident.id,
                    actor=actor,
                )
            else:
                recall_note = recall_resp.get("error", "Hindsight unavailable.")
                record_audit_event(
                    db,
                    action="HINDSIGHT_RECALL_SKIPPED",
                    details=f"Hindsight recall unavailable for {incident.id}: {recall_note}",
                    incident_id=incident.id,
                    actor=actor,
                )

        llm_result = llm_analyzer.analyze(
            incident_id=incident.id,
            title=incident.title,
            description=incident.description,
            service=incident.service,
            environment=incident.environment,
            severity=incident.severity,
            sanitized_log=incident.sanitized_log,
            parsed_summary={k: v for k, v in parsed.items() if k != "sanitized_log"},
            recalled_memories=recalled_memories,
            use_memory=use_memory,
        )

        memory_comparison = llm_result["memory_comparison"]
        if recall_note and use_memory:
            memory_comparison = f"[Hindsight Note: {recall_note}] {memory_comparison}"

        analysis = Analysis(
            incident_id=incident.id,
            category=llm_result["category"],
            error_signature=llm_result["error_signature"],
            affected_component=llm_result["affected_component"],
            possible_root_causes=llm_result["possible_root_causes"],
            evidence=llm_result["evidence"],
            investigation_steps=llm_result["investigation_steps"],
            recommendations=llm_result["recommendations"],
            possible_impact=llm_result["possible_impact"],
            confidence=llm_result["confidence"],
            used_memory=use_memory,
            recalled_memories=recalled_memories,
            memory_comparison=memory_comparison,
            llm_model=llm_result["llm_model"],
        )
        db.add(analysis)

        if incident.status == "New":
            incident.status = "Investigating"
        if llm_result.get("error_signature") and not incident.error_signature:
            incident.error_signature = llm_result["error_signature"]

        mode_label = "Hindsight Memory + Groq LLM" if use_memory else "Baseline No-Memory + Groq LLM"
        record_audit_event(
            db,
            action="AI_ANALYSIS_COMPLETED",
            details=(
                f"Completed {mode_label} analysis (category={analysis.category}, "
                f"confidence={analysis.confidence:.2f}, recalled={len(recalled_memories)})."
            ),
            incident_id=incident.id,
            actor=actor,
        )
        db.flush()
        return analysis

    def submit_feedback(
        self,
        db: Session,
        incident: Incident,
        payload: FeedbackCreate,
        actor: str = "developer",
    ) -> Dict[str, Any]:
        """Step 10 & 11: Record developer feedback and retain verified outcomes or failed attempts in Hindsight."""
        fb = Feedback(
            incident_id=incident.id,
            feedback_type=payload.feedback_type,
            comments=sanitize_text(payload.comments, max_length=3000),
            submitted_root_cause=sanitize_text(payload.actual_root_cause, max_length=3000),
            submitted_solution=sanitize_text(payload.corrected_solution, max_length=5000),
        )
        db.add(fb)
        db.flush()

        latest_analysis = incident.analyses[0] if incident.analyses else None
        category = latest_analysis.category if latest_analysis else "Incident"

        resolution: Optional[Resolution] = None
        hindsight_result: Optional[Dict[str, Any]] = None

        if payload.feedback_type == "solution_worked":
            root_cause = payload.actual_root_cause.strip() or (
                latest_analysis.possible_root_causes[0]
                if latest_analysis and latest_analysis.possible_root_causes
                else "Confirmed via developer verification"
            )
            solution = payload.corrected_solution.strip() or (
                "; ".join(latest_analysis.recommendations[:3])
                if latest_analysis and latest_analysis.recommendations
                else "Verified recommended troubleshooting steps"
            )
            resolution = Resolution(
                incident_id=incident.id,
                actual_root_cause=sanitize_text(root_cause, 3000),
                solution=sanitize_text(solution, 5000),
                outcome="worked",
                verified=True,
                retained_in_hindsight=False,
            )
            db.add(resolution)
            incident.status = "Resolved"

            content = hindsight_service.build_incident_memory_content(
                incident_id=incident.id,
                title=incident.title,
                description=incident.description,
                service=incident.service,
                environment=incident.environment,
                error_signature=incident.error_signature,
                error_category=category,
                status="Resolved",
                confirmed_root_cause=resolution.actual_root_cause,
                resolution_steps=resolution.solution,
                resolution_outcome="verified_resolution",
                developer_feedback=fb.comments or "Developer confirmed recommended solution worked.",
            )
            hindsight_result = hindsight_service.retain(
                content=content,
                context="verified_incident_resolution",
                document_id=incident.id,
                tags=[incident.service, incident.environment, incident.error_signature, "verified_resolution"],
                metadata={
                    "incident_id": incident.id,
                    "service": incident.service,
                    "environment": incident.environment,
                    "error_signature": incident.error_signature,
                    "outcome": "worked",
                    "verified": "true",
                },
            )
            if hindsight_result.get("success"):
                resolution.retained_in_hindsight = True
                resolution.hindsight_document_id = incident.id

            record_audit_event(
                db,
                action="FEEDBACK_SOLUTION_WORKED",
                details=f"Developer verified solution worked for {incident.id}. Retained in Hindsight={resolution.retained_in_hindsight}.",
                incident_id=incident.id,
                actor=actor,
            )

        elif payload.feedback_type == "solution_failed":
            if incident.status == "New":
                incident.status = "Investigating"
            failed_note = payload.comments or "Suggested AI troubleshooting steps did not resolve the incident."
            content = hindsight_service.build_incident_memory_content(
                incident_id=incident.id,
                title=incident.title,
                description=incident.description,
                service=incident.service,
                environment=incident.environment,
                error_signature=incident.error_signature,
                error_category=category,
                status=incident.status,
                confirmed_root_cause=payload.actual_root_cause or "",
                resolution_steps="Attempted previous recommendation (FAILED)",
                resolution_outcome="failed_attempt",
                developer_feedback=failed_note,
            )
            hindsight_result = hindsight_service.retain(
                content=content,
                context="failed_resolution_attempt",
                document_id=f"{incident.id}-failed-{fb.id}",
                tags=[incident.service, incident.environment, incident.error_signature, "failed_attempt"],
                metadata={
                    "incident_id": incident.id,
                    "service": incident.service,
                    "outcome": "failed",
                    "verified": "false",
                },
            )
            record_audit_event(
                db,
                action="FEEDBACK_SOLUTION_FAILED",
                details=f"Developer reported recommended solution failed for {incident.id}: {failed_note}",
                incident_id=incident.id,
                actor=actor,
            )

        elif payload.feedback_type == "corrected_solution":
            root_cause = payload.actual_root_cause.strip() or "Developer-corrected root cause"
            solution = payload.corrected_solution.strip() or payload.comments.strip()
            if not solution:
                raise ValueError("A corrected solution description is required when submitting corrected_solution feedback.")
            resolution = Resolution(
                incident_id=incident.id,
                actual_root_cause=sanitize_text(root_cause, 3000),
                solution=sanitize_text(solution, 5000),
                outcome="corrected",
                verified=True,
                retained_in_hindsight=False,
            )
            db.add(resolution)
            incident.status = "Resolved"

            content = hindsight_service.build_incident_memory_content(
                incident_id=incident.id,
                title=incident.title,
                description=incident.description,
                service=incident.service,
                environment=incident.environment,
                error_signature=incident.error_signature,
                error_category=category,
                status="Resolved",
                confirmed_root_cause=resolution.actual_root_cause,
                resolution_steps=resolution.solution,
                resolution_outcome="verified_corrected_resolution",
                developer_feedback=fb.comments or "Developer submitted corrected root cause and verified fix.",
            )
            hindsight_result = hindsight_service.retain(
                content=content,
                context="verified_corrected_resolution",
                document_id=incident.id,
                tags=[incident.service, incident.environment, incident.error_signature, "verified_resolution", "corrected"],
                metadata={
                    "incident_id": incident.id,
                    "service": incident.service,
                    "environment": incident.environment,
                    "error_signature": incident.error_signature,
                    "outcome": "corrected",
                    "verified": "true",
                },
            )
            if hindsight_result.get("success"):
                resolution.retained_in_hindsight = True
                resolution.hindsight_document_id = incident.id

            record_audit_event(
                db,
                action="FEEDBACK_CORRECTED_SOLUTION",
                details=f"Developer provided corrected verified solution for {incident.id}. Retained in Hindsight={resolution.retained_in_hindsight}.",
                incident_id=incident.id,
                actor=actor,
            )

        db.commit()
        db.refresh(fb)
        if resolution:
            db.refresh(resolution)

        return {
            "feedback": fb,
            "resolution": resolution,
            "hindsight_retain": hindsight_result,
        }

    def resolve_incident(
        self,
        db: Session,
        incident: Incident,
        payload: ResolveRequest,
        actor: str = "developer",
    ) -> Dict[str, Any]:
        """Confirm root cause and resolution, update incident status, and retain in Hindsight."""
        latest_analysis = incident.analyses[0] if incident.analyses else None
        category = latest_analysis.category if latest_analysis else "Incident"

        resolution = Resolution(
            incident_id=incident.id,
            actual_root_cause=sanitize_text(payload.actual_root_cause, 3000),
            solution=sanitize_text(payload.solution, 5000),
            outcome="worked",
            verified=payload.verified,
            retained_in_hindsight=False,
        )
        db.add(resolution)
        incident.status = "Resolved" if payload.verified else "Identified"

        hindsight_result: Optional[Dict[str, Any]] = None
        if payload.retain_in_memory:
            outcome_label = "verified_resolution" if payload.verified else "pending_investigation"
            content = hindsight_service.build_incident_memory_content(
                incident_id=incident.id,
                title=incident.title,
                description=incident.description,
                service=incident.service,
                environment=incident.environment,
                error_signature=incident.error_signature,
                error_category=category,
                status=incident.status,
                confirmed_root_cause=resolution.actual_root_cause,
                resolution_steps=resolution.solution,
                resolution_outcome=outcome_label,
                developer_feedback=payload.comments,
            )
            hindsight_result = hindsight_service.retain(
                content=content,
                context=outcome_label,
                document_id=incident.id,
                tags=[incident.service, incident.environment, incident.error_signature, outcome_label],
                metadata={
                    "incident_id": incident.id,
                    "service": incident.service,
                    "environment": incident.environment,
                    "error_signature": incident.error_signature,
                    "verified": str(payload.verified).lower(),
                },
            )
            if hindsight_result.get("success"):
                resolution.retained_in_hindsight = True
                resolution.hindsight_document_id = incident.id

        record_audit_event(
            db,
            action="INCIDENT_RESOLVED",
            details=(
                f"Incident {incident.id} marked {incident.status} (verified={payload.verified}). "
                f"Hindsight retained={resolution.retained_in_hindsight}."
            ),
            incident_id=incident.id,
            actor=actor,
        )

        db.commit()
        db.refresh(resolution)
        return {"resolution": resolution, "hindsight_retain": hindsight_result}


incident_agent = IncidentAgent()
