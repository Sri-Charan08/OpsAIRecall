"""Health check and system configuration status routes."""

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.services.hindsight_service import hindsight_service
from app.services.llm_analyzer import llm_analyzer

router = APIRouter(prefix="/api", tags=["Health & Settings"])


@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    """Report application, database, Groq LLM, and Hindsight connectivity status."""
    db_ok = False
    db_error = None
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    except Exception as exc:
        db_error = str(exc)

    hindsight_status = hindsight_service.health_check()
    llm_status = llm_analyzer.health_check()

    overall = "healthy" if (db_ok and hindsight_status.get("connected") and llm_status.get("configured")) else "degraded"

    return {
        "status": overall,
        "app": settings.APP_NAME,
        "environment": settings.APP_ENV,
        "database": {
            "connected": db_ok,
            "dialect": "sqlite" if settings.DATABASE_URL.startswith("sqlite") else "postgresql",
            "error": db_error,
        },
        "hindsight": hindsight_status,
        "llm": llm_status,
    }


@router.get("/settings")
def get_safe_settings():
    """Return non-secret runtime configuration for the Settings page."""
    return {
        "app_name": settings.APP_NAME,
        "app_env": settings.APP_ENV,
        "database_dialect": "sqlite" if settings.DATABASE_URL.startswith("sqlite") else "postgresql",
        "groq_model": settings.GROQ_MODEL,
        "groq_configured": settings.is_groq_configured,
        "hindsight_base_url": settings.HINDSIGHT_BASE_URL,
        "hindsight_bank_id": settings.HINDSIGHT_BANK_ID,
        "hindsight_configured": settings.is_hindsight_configured,
        "max_upload_size_kb": settings.MAX_UPLOAD_SIZE_BYTES // 1024,
        "allowed_log_extensions": sorted(settings.allowed_extensions_set),
    }
