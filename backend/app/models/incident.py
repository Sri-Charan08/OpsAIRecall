"""SQLAlchemy relational models for OpsRecall incident management."""

from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Incident(Base):
    __tablename__ = "incidents"

    id = Column(String(32), primary_key=True, index=True)  # e.g., INC-2026-0001
    tenant_id = Column(String(64), nullable=False, default="default", index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=False, default="")
    service = Column(String(120), nullable=False, index=True)
    environment = Column(String(64), nullable=False, default="production", index=True)
    severity = Column(String(32), nullable=False, default="High", index=True)
    status = Column(String(32), nullable=False, default="New", index=True)
    error_signature = Column(String(255), nullable=False, default="", index=True)
    raw_log = Column(Text, nullable=False, default="")
    sanitized_log = Column(Text, nullable=False, default="")
    parsed_summary = Column(JSON, nullable=True)
    is_synthetic = Column(Boolean, nullable=False, default=False, index=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    analyses = relationship(
        "Analysis", back_populates="incident", cascade="all, delete-orphan", order_by="Analysis.created_at.desc()"
    )
    resolutions = relationship(
        "Resolution", back_populates="incident", cascade="all, delete-orphan", order_by="Resolution.resolved_at.desc()"
    )
    feedbacks = relationship(
        "Feedback", back_populates="incident", cascade="all, delete-orphan", order_by="Feedback.created_at.desc()"
    )
    activity_logs = relationship(
        "ActivityLog", back_populates="incident", cascade="all, delete-orphan", order_by="ActivityLog.timestamp.desc()"
    )

    __table_args__ = (
        Index("ix_incidents_service_env", "service", "environment"),
        Index("ix_incidents_status_sev", "status", "severity"),
    )


class Analysis(Base):
    __tablename__ = "analyses"

    id = Column(Integer, primary_key=True, autoincrement=True)
    incident_id = Column(String(32), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True)
    category = Column(String(120), nullable=False, index=True)
    error_signature = Column(String(255), nullable=False, default="")
    affected_component = Column(String(160), nullable=False, default="")
    possible_root_causes = Column(JSON, nullable=False, default=list)
    evidence = Column(JSON, nullable=False, default=list)
    investigation_steps = Column(JSON, nullable=False, default=list)
    recommendations = Column(JSON, nullable=False, default=list)
    possible_impact = Column(Text, nullable=False, default="")
    confidence = Column(Float, nullable=False, default=0.0)
    used_memory = Column(Boolean, nullable=False, default=True)
    recalled_memories = Column(JSON, nullable=False, default=list)
    memory_comparison = Column(Text, nullable=False, default="")
    llm_model = Column(String(120), nullable=False, default="")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)

    incident = relationship("Incident", back_populates="analyses")


class Resolution(Base):
    __tablename__ = "resolutions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    incident_id = Column(String(32), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True)
    actual_root_cause = Column(Text, nullable=False)
    solution = Column(Text, nullable=False)
    outcome = Column(String(32), nullable=False, default="worked")  # worked | failed | corrected
    verified = Column(Boolean, nullable=False, default=False, index=True)
    retained_in_hindsight = Column(Boolean, nullable=False, default=False)
    hindsight_document_id = Column(String(128), nullable=True)
    resolved_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)

    incident = relationship("Incident", back_populates="resolutions")


class Feedback(Base):
    __tablename__ = "feedbacks"

    id = Column(Integer, primary_key=True, autoincrement=True)
    incident_id = Column(String(32), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True)
    feedback_type = Column(String(48), nullable=False)  # solution_worked | solution_failed | corrected_solution
    comments = Column(Text, nullable=False, default="")
    submitted_root_cause = Column(Text, nullable=False, default="")
    submitted_solution = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)

    incident = relationship("Incident", back_populates="feedbacks")


class ActivityLog(Base):
    __tablename__ = "activity_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    incident_id = Column(String(32), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=True, index=True)
    action = Column(String(120), nullable=False, index=True)
    details = Column(Text, nullable=False, default="")
    actor = Column(String(120), nullable=False, default="system")
    timestamp = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)

    incident = relationship("Incident", back_populates="activity_logs")
