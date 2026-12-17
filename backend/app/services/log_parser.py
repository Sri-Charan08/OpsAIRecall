"""Dedicated multi-format log analysis engine for OpsRecall.

Supports Python, Java, Node.js, PostgreSQL, MySQL, Redis, Docker, and HTTP logs.
Produces a sanitized copy for AI/memory processing while preserving raw logs in DB.
"""

import re
from collections import Counter
from typing import Any, Dict, List

from app.utils.security import redact_sensitive_data, sanitize_log_text

TIMESTAMP_PATTERNS = [
    re.compile(r"\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?\b"),
    re.compile(r"\b\d{4}/\d{2}/\d{2} \d{2}:\d{2}:\d{2}\b"),
    re.compile(r"\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}\s+\d{2}:\d{2}:\d{2}\b"),
]

LEVEL_PATTERN = re.compile(r"\b(CRITICAL|FATAL|SEVERE|ERROR|ERR|WARN|WARNING|INFO|DEBUG|PANIC)\b", re.IGNORECASE)

EXCEPTION_PATTERNS = [
    re.compile(r"\b([A-Za-z_][\w.]*(?:Error|Exception|Timeout|Failure|Fault|Panic))\b"),
    re.compile(r"\b(ECONNREFUSED|ETIMEDOUT|ENOTFOUND|ECONNRESET|OOMKilled|CrashLoopBackOff|SIGKILL|SIGTERM)\b"),
    re.compile(r"\b(HTTP\s*(?:500|502|503|504|401|403|429)|status[=:\s]+(?:500|502|503|504|401|403|429))\b", re.IGNORECASE),
    re.compile(r"\b(SQLSTATE\[[0-9A-Z]+\]|FATAL:\s+remaining connection slots|OutOfMemoryError)\b", re.IGNORECASE),
]

SERVICE_HINT_PATTERNS = [
    re.compile(r"(?i)(?:service|svc|app|component|container|pod)[=:\s]+['\"]?([a-z0-9][a-z0-9\-_]{2,40})['\"]?"),
    re.compile(r"\[([a-z0-9][a-z0-9\-_]{2,35}-service)\]"),
]

TECHNOLOGY_PATTERNS: dict[str, re.Pattern[str]] = {
    "PostgreSQL": re.compile(r"(?i)(postgres|postgresql|psycopg2|asyncpg|pgbouncer|SQLSTATE|remaining connection slots|deadlock detected)"),
    "MySQL": re.compile(r"(?i)(mysql|pymysql|innodb|ER_CON_COUNT_ERROR|Too many connections)"),
    "Redis": re.compile(r"(?i)(redis|ioredis|aioredis|ECONNREFUSED.*6379|MISCONF|CLUSTERDOWN|LOADING Redis)"),
    "Java": re.compile(r"(?i)(java\.lang\.|OutOfMemoryError|Java heap space|GC overhead limit|Caused by:|at [a-z0-9_.]+\([A-Za-z0-9_]+\.java:\d+\))"),
    "Python": re.compile(r"(?i)(Traceback \(most recent call last\):|File \"[^\"]+\.py\", line \d+|uvicorn|fastapi|sqlalchemy)"),
    "Node.js": re.compile(r"(?i)(node:internal|UnhandledPromiseRejection|at Object\.<anonymous>|TypeError:|ECONNREFUSED|express|axios)"),
    "Docker": re.compile(r"(?i)(docker|container|OOMKilled|Exit Code 137|Exit Code 1|CrashLoopBackOff|kubelet|entrypoint)"),
    "HTTP": re.compile(r"(?i)(502 Bad Gateway|504 Gateway Timeout|500 Internal Server Error|upstream prematurely closed|nginx|envoy|JWT|401 Unauthorized)"),
}

SIGNATURE_RULES: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"(?i)(pool.*exhaust|QueuePool limit|connection acquisition timeout|remaining connection slots|too many connections|timeout expired.*postgres|psycopg2.*timeout)"), "db_connection_pool_exhaustion"),
    (re.compile(r"(?i)(OutOfMemoryError|Java heap space|GC overhead limit|heap memory)"), "java_heap_oom"),
    (re.compile(r"(?i)(redis.*ECONNREFUSED|ConnectionRefusedError.*6379|Error connecting to Redis|redis.*connection refused)"), "redis_connection_refused"),
    (re.compile(r"(?i)(502 Bad Gateway|upstream prematurely closed|upstream timed out|connect\(\) failed.*111: Connection refused)"), "http_502_bad_gateway"),
    (re.compile(r"(?i)(JWT|token expired|TokenExpiredError|SignatureExpired|401 Unauthorized|invalid_token)"), "auth_token_expired"),
    (re.compile(r"(?i)(OOMKilled|Exit Code 137|Killed.*memory|container exited with code 137|CrashLoopBackOff)"), "docker_container_oom_crash"),
    (re.compile(r"(?i)(missing.*env|KeyError:|EnvironmentError|undefined.*process\.env|required environment variable)"), "missing_env_configuration"),
    (re.compile(r"(?i)(slow query|statement timeout|canceling statement due to statement timeout|execution time exceeded|lock wait timeout)"), "slow_database_query"),
    (re.compile(r"(?i)(payment.*timeout|stripe.*timeout|gateway.*ETIMEDOUT|ReadTimeout.*payment)"), "external_api_timeout"),
    (re.compile(r"(?i)(deployment failed|rollout.*failed|healthcheck failed|image pull|migration failed)"), "deployment_failure"),
]

STACK_TRACE_LINE = re.compile(
    r"(^\s+at\s+.+$|^\s*File\s+\".+\",\s+line\s+\d+|^\s*Caused by:|Traceback \(most recent call last\):)",
    re.MULTILINE,
)


def _normalize_line_for_grouping(line: str) -> str:
    """Normalize timestamps, numbers, UUIDs, and IPs to detect repeated error lines."""
    norm = re.sub(r"\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?", "<TS>", line)
    norm = re.sub(r"\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b", "<UUID>", norm, flags=re.I)
    norm = re.sub(r"\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b", "<IP>", norm)
    norm = re.sub(r"\b\d+\b", "<N>", norm)
    return norm.strip()


def parse_logs(raw_log: str, fallback_service: str = "") -> Dict[str, Any]:
    """Parse raw logs across heterogeneous formats and return sanitized text + structured metadata."""
    cleaned = sanitize_log_text(raw_log)
    if not cleaned.strip():
        return {
            "sanitized_log": "",
            "redactions_applied": 0,
            "line_count": 0,
            "timestamps": [],
            "error_levels": {},
            "exceptions": [],
            "detected_technologies": [],
            "service_hints": [fallback_service] if fallback_service else [],
            "stack_traces": [],
            "repeated_errors": [],
            "error_signature": "unknown_empty_log",
            "key_error_lines": [],
        }

    sanitized_log, redactions_applied = redact_sensitive_data(cleaned)
    lines = sanitized_log.splitlines()

    timestamps: List[str] = []
    for pat in TIMESTAMP_PATTERNS:
        timestamps.extend(pat.findall(sanitized_log))
    unique_timestamps = list(dict.fromkeys(timestamps))[:20]

    level_counts = Counter(m.upper() for m in LEVEL_PATTERN.findall(sanitized_log))

    exceptions: List[str] = []
    for pat in EXCEPTION_PATTERNS:
        for match in pat.findall(sanitized_log):
            val = match.strip() if isinstance(match, str) else " ".join(match).strip()
            if val and len(val) > 2:
                exceptions.append(val)
    unique_exceptions = list(dict.fromkeys(exceptions))[:15]

    detected_technologies = [
        tech for tech, pat in TECHNOLOGY_PATTERNS.items() if pat.search(sanitized_log)
    ]

    service_hints: List[str] = []
    for pat in SERVICE_HINT_PATTERNS:
        service_hints.extend(pat.findall(sanitized_log))
    if fallback_service and fallback_service not in service_hints:
        service_hints.insert(0, fallback_service)
    service_hints = list(dict.fromkeys(service_hints))[:10]

    stack_trace_lines = [line.strip() for line in lines if STACK_TRACE_LINE.search(line)][:20]

    error_lines = [
        line.strip()
        for line in lines
        if re.search(r"\b(ERROR|CRITICAL|FATAL|SEVERE|PANIC|Exception|Error|Timeout|Refused|502|500|OOMKilled)\b", line, re.I)
    ]
    grouped_errors = Counter(_normalize_line_for_grouping(line) for line in error_lines)
    repeated_errors = [
        {"pattern": pattern, "count": count}
        for pattern, count in grouped_errors.most_common(5)
        if count >= 2
    ]

    error_signature = infer_error_signature(sanitized_log, unique_exceptions)

    return {
        "sanitized_log": sanitized_log,
        "redactions_applied": redactions_applied,
        "line_count": len(lines),
        "timestamps": unique_timestamps,
        "error_levels": dict(level_counts),
        "exceptions": unique_exceptions,
        "detected_technologies": detected_technologies,
        "service_hints": service_hints,
        "stack_traces": stack_trace_lines,
        "repeated_errors": repeated_errors,
        "error_signature": error_signature,
        "key_error_lines": error_lines[:15],
    }


def infer_error_signature(text: str, exceptions: List[str] | None = None) -> str:
    """Derive a normalized, deterministic error signature from sanitized log content."""
    for pattern, signature in SIGNATURE_RULES:
        if pattern.search(text):
            return signature
    if exceptions:
        first = re.sub(r"[^a-zA-Z0-9]+", "_", exceptions[0]).strip("_").lower()
        if first:
            return first[:64]
    return "unclassified_runtime_error"
