"""Pydantic v2 request and response schemas for OpsRecall API."""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


SeverityLevel = Literal["Critical", "High", "Medium", "Low"]
IncidentStatus = Literal["New", "Investigating", "Identified", "Resolved", "Closed"]
FeedbackType = Literal["solution_worked", "solution_failed", "corrected_solution"]


class IncidentCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=255)
    description: str = Field(default="", max_length=5000)
    service: str = Field(..., min_length=2, max_length=120)
    environment: str = Field(default="production", min_length=2, max_length=64)
    severity: SeverityLevel = "High"
    raw_log: str = Field(default="", max_length=200000)
    is_synthetic: bool = False
    auto_analyze: bool = True
    use_memory: bool = True


class IncidentUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=255)
    description: Optional[str] = Field(default=None, max_length=5000)
    service: Optional[str] = Field(default=None, min_length=2, max_length=120)
    environment: Optional[str] = Field(default=None, min_length=2, max_length=64)
    severity: Optional[SeverityLevel] = None
    status: Optional[IncidentStatus] = None


class AnalyzeRequest(BaseModel):
    use_memory: bool = True


class FeedbackCreate(BaseModel):
    feedback_type: FeedbackType
    comments: str = Field(default="", max_length=3000)
    actual_root_cause: str = Field(default="", max_length=3000)
    corrected_solution: str = Field(default="", max_length=5000)


class ResolveRequest(BaseModel):
    actual_root_cause: str = Field(..., min_length=3, max_length=3000)
    solution: str = Field(..., min_length=3, max_length=5000)
    verified: bool = True
    retain_in_memory: bool = True
    comments: str = Field(default="", max_length=2000)


class RecalledMemoryItem(BaseModel):
    id: str = ""
    text: str
    type: Optional[str] = None
    context: Optional[str] = None
    document_id: Optional[str] = None
    mentioned_at: Optional[str] = None
    tags: List[str] = Field(default_factory=list)
    entities: List[str] = Field(default_factory=list)
    metadata: Dict[str, Any] = Field(default_factory=dict)
    score: Optional[float] = None


class AnalysisOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    incident_id: str
    category: str
    error_signature: str
    affected_component: str
    possible_root_causes: List[str]
    evidence: List[str]
    investigation_steps: List[str]
    recommendations: List[str]
    possible_impact: str
    confidence: float
    used_memory: bool
    recalled_memories: List[Dict[str, Any]]
    memory_comparison: str
    llm_model: str
    created_at: datetime


class ResolutionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    incident_id: str
    actual_root_cause: str
    solution: str
    outcome: str
    verified: bool
    retained_in_hindsight: bool
    hindsight_document_id: Optional[str]
    resolved_at: datetime


class FeedbackOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    incident_id: str
    feedback_type: str
    comments: str
    submitted_root_cause: str
    submitted_solution: str
    created_at: datetime


class ActivityLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    incident_id: Optional[str]
    action: str
    details: str
    actor: str
    timestamp: datetime


class IncidentSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    description: str
    service: str
    environment: str
    severity: str
    status: str
    error_signature: str
    is_synthetic: bool
    created_at: datetime
    updated_at: datetime
    latest_confidence: Optional[float] = None
    has_verified_resolution: bool = False
    used_memory: Optional[bool] = None


class IncidentDetailOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    tenant_id: str
    title: str
    description: str
    service: str
    environment: str
    severity: str
    status: str
    error_signature: str
    raw_log: str
    sanitized_log: str
    parsed_summary: Optional[Dict[str, Any]] = None
    is_synthetic: bool
    created_at: datetime
    updated_at: datetime
    analyses: List[AnalysisOut] = Field(default_factory=list)
    resolutions: List[ResolutionOut] = Field(default_factory=list)
    feedbacks: List[FeedbackOut] = Field(default_factory=list)
    activity_logs: List[ActivityLogOut] = Field(default_factory=list)


class MemoryRetainRequest(BaseModel):
    incident_id: Optional[str] = None
    content: str = Field(..., min_length=5, max_length=20000)
    context: str = Field(default="incident_resolution", max_length=255)
    tags: List[str] = Field(default_factory=list)
    metadata: Dict[str, str] = Field(default_factory=dict)


class MemoryRecallRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=2000)
    limit_tokens: int = Field(default=4096, ge=256, le=16384)
    tags: Optional[List[str]] = None
    budget: Literal["low", "mid", "high"] = "mid"


class MemoryReflectRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=2000)
    context: Optional[str] = Field(default=None, max_length=2000)
    budget: Literal["low", "mid", "high"] = "mid"


class MemoryOperationResponse(BaseModel):
    success: bool
    configured: bool
    bank_id: str
    data: Dict[str, Any] = Field(default_factory=dict)
    error: Optional[str] = None
