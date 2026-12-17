"""Centralized configuration for OpsRecall backend."""

from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env files."""

    model_config = SettingsConfigDict(
        env_file=(str(ROOT_DIR / ".env"), str(BACKEND_DIR / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "OpsRecall"
    APP_ENV: str = "development"
    LOG_LEVEL: str = "INFO"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    MAX_UPLOAD_SIZE_BYTES: int = 2 * 1024 * 1024  # 2 MB
    ALLOWED_LOG_EXTENSIONS: str = ".log,.txt"

    # Database: SQLite locally, PostgreSQL via DATABASE_URL in production
    DATABASE_URL: str = f"sqlite:///{(BACKEND_DIR / 'opsrecall.db').as_posix()}"

    # Groq LLM Configuration
    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "llama-3.3-70b-versatile"

    # Hindsight Memory Engine Configuration
    HINDSIGHT_BASE_URL: str = "https://api.hindsight.vectorize.io"
    HINDSIGHT_API_KEY: str = ""
    HINDSIGHT_BANK_ID: str = "opsrecall-engineering"

    # Security / Tenant Isolation
    DEFAULT_TENANT_ID: str = "default"

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def allowed_extensions_set(self) -> set[str]:
        return {ext.strip().lower() for ext in self.ALLOWED_LOG_EXTENSIONS.split(",") if ext.strip()}

    @property
    def is_groq_configured(self) -> bool:
        key = (self.GROQ_API_KEY or "").strip()
        return bool(key) and key != "your_groq_api_key_here"

    @property
    def is_hindsight_configured(self) -> bool:
        base = (self.HINDSIGHT_BASE_URL or "").strip()
        key = (self.HINDSIGHT_API_KEY or "").strip()
        if not base:
            return False
        # Local self-hosted Hindsight (e.g. http://localhost:8888) may not require an API key,
        # whereas Hindsight Cloud requires an API key.
        if "vectorize.io" in base:
            return bool(key) and key != "your_hindsight_api_key_here"
        return True


settings = Settings()
