"""Seed script to populate OpsRecall with clearly labeled synthetic demonstration incidents.

Usage:
    cd backend
    .venv/Scripts/python.exe ../scripts/seed_data.py
"""

import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
SAMPLE_DIR = ROOT_DIR / "sample_data"
sys.path.insert(0, str(BACKEND_DIR))

from app.agents.incident_agent import incident_agent  # noqa: E402
from app.database import SessionLocal, init_db  # noqa: E402
from app.models.incident import Incident  # noqa: E402
from app.schemas.incident import IncidentCreate, ResolveRequest  # noqa: E402

SYNTHETIC_INCIDENTS = [
    {
        "file": "01_postgresql_connection_timeout.log",
        "title": "[Synthetic] PostgreSQL connection pool exhaustion in checkout-service",
        "description": "Synthetic demo incident: QueuePool exhausted during peak checkout traffic.",
        "service": "checkout-service",
        "environment": "production",
        "severity": "Critical",
        "resolve": {
            "actual_root_cause": "SQLAlchemy QueuePool size (10) and overflow (5) exhausted by unclosed long-running transactions.",
            "solution": "Increased pool_size to 25, enabled PgBouncer transaction pooling, and added pool_timeout=15s with explicit session close.",
        },
    },
    {
        "file": "02_payment_api_timeout.log",
        "title": "[Synthetic] External Payment Gateway ReadTimeout",
        "description": "Synthetic demo incident: Upstream payment processor timing out after 15s.",
        "service": "payment-service",
        "environment": "production",
        "severity": "High",
        "resolve": {
            "actual_root_cause": "Missing circuit breaker and overly long synchronous HTTP timeout during upstream gateway latency spike.",
            "solution": "Configured 5s connect/read timeout with exponential backoff retries and circuit breaker fallback queue.",
        },
    },
    {
        "file": "03_java_heap_memory_error.log",
        "title": "[Synthetic] Java Heap OutOfMemoryError in analytics-worker",
        "description": "Synthetic demo incident: CSV export job buffered entire dataset in heap memory.",
        "service": "analytics-worker",
        "environment": "staging",
        "severity": "Critical",
        "resolve": None,
    },
    {
        "file": "04_http_502_bad_gateway.log",
        "title": "[Synthetic] Nginx HTTP 502 Bad Gateway on catalog search",
        "description": "Synthetic demo incident: Upstream catalog pods unreachable on port 8080.",
        "service": "api-gateway",
        "environment": "production",
        "severity": "High",
        "resolve": None,
    },
    {
        "file": "05_auth_token_expiry.log",
        "title": "[Synthetic] JWT TokenExpiredError causing 401 failures",
        "description": "Synthetic demo incident: Clients sending expired JWT tokens without refresh interceptor.",
        "service": "auth-service",
        "environment": "production",
        "severity": "Medium",
        "resolve": {
            "actual_root_cause": "Mobile client refresh token race condition and 90-second NTP clock drift on auth-node-03.",
            "solution": "Synchronized NTP across auth cluster and added 30s clockTolerance plus proactive token refresh.",
        },
    },
    {
        "file": "06_redis_connection_refused.log",
        "title": "[Synthetic] Redis ECONNREFUSED in session-gateway",
        "description": "Synthetic demo incident: Session store connections refused on port 6379 after failover.",
        "service": "session-gateway",
        "environment": "production",
        "severity": "High",
        "resolve": None,
    },
    {
        "file": "07_docker_container_crash.log",
        "title": "[Synthetic] Docker container OOMKilled (Exit Code 137)",
        "description": "Synthetic demo incident: image-processor container exceeded 1024Mi cgroup limit.",
        "service": "image-processor",
        "environment": "production",
        "severity": "Critical",
        "resolve": None,
    },
    {
        "file": "08_failed_deployment.log",
        "title": "[Synthetic] Inventory service rollout failed during migration",
        "description": "Synthetic demo incident: Duplicate Alembic column migration aborted startup.",
        "service": "inventory-service",
        "environment": "staging",
        "severity": "High",
        "resolve": None,
    },
    {
        "file": "09_slow_database_query.log",
        "title": "[Synthetic] PostgreSQL statement timeout on ledger report",
        "description": "Synthetic demo incident: Full table scan on ledger_entries lacking composite index.",
        "service": "reporting-api",
        "environment": "production",
        "severity": "Medium",
        "resolve": None,
    },
    {
        "file": "10_missing_env_variable.log",
        "title": "[Synthetic] Missing SMTP_RELAY_SECRET startup crash",
        "description": "Synthetic demo incident: New Secret Manager key not mounted into notification-worker.",
        "service": "notification-worker",
        "environment": "staging",
        "severity": "Medium",
        "resolve": None,
    },
]


def main() -> None:
    init_db()
    db = SessionLocal()
    try:
        existing_synthetic = db.query(Incident).filter(Incident.is_synthetic.is_(True)).count()
        if existing_synthetic > 0:
            print(f"Database already has {existing_synthetic} synthetic incident(s). Skipping duplicate seed.")
            return

        for item in SYNTHETIC_INCIDENTS:
            raw_log = (SAMPLE_DIR / item["file"]).read_text(encoding="utf-8")
            payload = IncidentCreate(
                title=item["title"],
                description=item["description"],
                service=item["service"],
                environment=item["environment"],
                severity=item["severity"],
                raw_log=raw_log,
                is_synthetic=True,
                auto_analyze=False,
                use_memory=False,
            )
            inc, _, _ = incident_agent.create_incident(db, payload, actor="seed-script")
            print(f"Seeded {inc.id}: {inc.title} (signature={inc.error_signature})")

            if item["resolve"]:
                incident_agent.resolve_incident(
                    db,
                    inc,
                    ResolveRequest(
                        actual_root_cause=item["resolve"]["actual_root_cause"],
                        solution=item["resolve"]["solution"],
                        verified=True,
                        retain_in_memory=True,
                        comments="Seeded synthetic verified resolution.",
                    ),
                    actor="seed-script",
                )
                print(f"  -> Resolved {inc.id} (synthetic)")
    finally:
        db.close()


if __name__ == "__main__":
    main()
