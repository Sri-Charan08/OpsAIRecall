"""Security utilities: credential redaction, input sanitization, file validation, and audit helpers."""

import os
import re
from pathlib import Path
from typing import Tuple

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.config import settings
from app.models.incident import ActivityLog

# Patterns for redacting sensitive credentials before external AI/memory processing
REDACTION_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"(?i)(postgres(?:ql)?|mysql|redis|mongodb(?:\+srv)?|amqp|http|https)://([^:\s/@]+):([^@\s/]+)@"), r"\1://\2:[REDACTED]@"),
    (re.compile(r"(?i)(authorization\s*[:=]\s*bearer\s+)[A-Za-z0-9\-._~+/]+=*"), r"\1[REDACTED_TOKEN]"),
    (re.compile(r"(?i)(api[_-]?key|secret[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?token|password|passwd|pwd|client[_-]?secret|private[_-]?key)\s*([:=])\s*['\"]?([^\s'\",;\]\}]+)['\"]?"), r"\1\2[REDACTED]"),
    (re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b"), "[REDACTED_JWT]"),
    (re.compile(r"\b(sk-[A-Za-z0-9]{16,}|gsk_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,})\b"), "[REDACTED_KEY]"),
    (re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----"), "[REDACTED_PRIVATE_KEY]"),
]


def redact_sensitive_data(text: str) -> Tuple[str, int]:
    """Redact credentials, tokens, passwords, and private keys from log text.

    Returns a tuple of (redacted_text, redaction_count).
    """
    if not text:
        return "", 0
    redacted = text
    total_count = 0
    for pattern, replacement in REDACTION_PATTERNS:
        redacted, count = pattern.subn(replacement, redacted)
        total_count += count
    return redacted, total_count


def sanitize_text(value: str, max_length: int = 5000) -> str:
    """Strip control characters (except newlines/tabs) and bound length."""
    if value is None:
        return ""
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", value)
    return cleaned.strip()[:max_length]


def sanitize_log_text(value: str, max_length: int = 200_000) -> str:
    """Clean control characters from raw logs while keeping formatting intact."""
    if value is None:
        return ""
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", value)
    return cleaned[:max_length]


async def validate_and_read_log_file(file: UploadFile) -> str:
    """Validate uploaded log file extension, size, and UTF-8 content."""
    if not file or not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No log file provided.",
        )

    filename = os.path.basename(file.filename)
    ext = Path(filename).suffix.lower()
    if ext not in settings.allowed_extensions_set:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file extension '{ext}'. Allowed extensions: {', '.join(sorted(settings.allowed_extensions_set))}.",
        )

    content_bytes = await file.read()
    if not content_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded log file is empty.",
        )

    if len(content_bytes) > settings.MAX_UPLOAD_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_BYTES // 1024} KB.",
        )

    try:
        decoded = content_bytes.decode("utf-8")
    except UnicodeDecodeError:
        try:
            decoded = content_bytes.decode("latin-1")
        except UnicodeDecodeError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Log file must be valid UTF-8 or plain text.",
            ) from exc

    return sanitize_log_text(decoded)


def record_audit_event(
    db: Session,
    action: str,
    details: str,
    incident_id: str | None = None,
    actor: str = "system",
) -> ActivityLog:
    """Persist an audit trail entry in ActivityLog."""
    entry = ActivityLog(
        incident_id=incident_id,
        action=action,
        details=sanitize_text(details, max_length=2000),
        actor=sanitize_text(actor, max_length=120) or "system",
    )
    db.add(entry)
    db.flush()
    return entry
