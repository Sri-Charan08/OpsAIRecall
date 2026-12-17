"""Mocked unit & API integration tests for OpsRecall backend workflows."""

from unittest.mock import patch


MOCK_LLM_RESULT_BASELINE = {
    "category": "Database Connection",
    "error_signature": "db_connection_pool_exhaustion",
    "affected_component": "checkout-service",
    "severity": "Critical",
    "possible_root_causes": ["Connection pool saturation", "Slow database queries"],
    "evidence": ["QueuePool limit of size 10 overflow 5 reached"],
    "possible_impact": "Checkout requests returning HTTP 500.",
    "investigation_steps": ["Check pg_stat_activity", "Inspect pool_size config"],
    "recommendations": ["Inspect active DB connections", "Review pool configuration"],
    "memory_comparison": "No historical incident memory was used (baseline mode).",
    "confidence": 0.72,
    "llm_model": "llama-3.3-70b-versatile",
}

MOCK_LLM_RESULT_WITH_MEMORY = {
    "category": "Database Connection",
    "error_signature": "db_connection_pool_exhaustion",
    "affected_component": "billing-service",
    "severity": "High",
    "possible_root_causes": [
        "Connection pool exhaustion matching historical incident INC-2026-0001",
    ],
    "evidence": ["QueuePool limit of size 10 overflow 0 reached"],
    "possible_impact": "Billing invoice batch aborted.",
    "investigation_steps": ["Verify PgBouncer routing", "Check unclosed SQLAlchemy sessions"],
    "recommendations": [
        "Apply verified fix from INC-2026-0001: increase pool_size and enable PgBouncer transaction pooling",
    ],
    "memory_comparison": "Matched historical incident INC-2026-0001 where checkout-service suffered QueuePool exhaustion.",
    "confidence": 0.91,
    "llm_model": "llama-3.3-70b-versatile",
}


def test_health_and_settings_endpoints(client):
    r_health = client.get("/api/health")
    assert r_health.status_code == 200
    body = r_health.json()
    assert body["database"]["connected"] is True
    assert "hindsight" in body
    assert "llm" in body

    r_settings = client.get("/api/settings")
    assert r_settings.status_code == 200
    assert r_settings.json()["hindsight_bank_id"] == "opsrecall-engineering"


def test_full_incident_lifecycle_with_mocked_ai_and_hindsight(client):
    with (
        patch("app.agents.incident_agent.hindsight_service.recall") as mock_recall,
        patch("app.agents.incident_agent.hindsight_service.retain") as mock_retain,
        patch("app.agents.incident_agent.hindsight_service.list_memories") as mock_list,
        patch("app.agents.incident_agent.llm_analyzer.analyze") as mock_analyze,
    ):
        mock_recall.return_value = {
            "success": True,
            "configured": True,
            "bank_id": "opsrecall-engineering",
            "results": [],
            "count": 0,
        }
        mock_retain.return_value = {
            "success": True,
            "configured": True,
            "bank_id": "opsrecall-engineering",
            "items_count": 1,
            "document_id": "INC-2026-0001",
        }
        mock_list.return_value = {
            "success": True,
            "configured": True,
            "bank_id": "opsrecall-engineering",
            "items": [],
            "total": 0,
        }
        mock_analyze.return_value = MOCK_LLM_RESULT_BASELINE

        # 1. Create Incident 1
        r1 = client.post(
            "/api/incidents",
            json={
                "title": "PostgreSQL timeout in checkout-service",
                "description": "Users getting 500 during checkout",
                "service": "checkout-service",
                "environment": "production",
                "severity": "Critical",
                "raw_log": "2026-12-16T14:12:03Z ERROR QueuePool limit of size 10 overflow 5 reached",
                "auto_analyze": True,
                "use_memory": True,
            },
        )
        assert r1.status_code == 201
        inc1 = r1.json()["incident"]
        assert inc1["id"].startswith("INC-")
        assert inc1["status"] == "Investigating"
        assert r1.json()["analysis"]["confidence"] == 0.72

        # 2. Submit negative feedback -> must NOT mark verified or Resolved
        r_fail = client.post(
            f"/api/incidents/{inc1['id']}/feedback",
            json={"feedback_type": "solution_failed", "comments": "Restarting pod did not help"},
        )
        assert r_fail.status_code == 200
        assert r_fail.json()["resolution"] is None
        assert r_fail.json()["status"] == "Investigating"

        # 3. Submit corrected solution -> marks Resolved & retains in Hindsight
        r_fix = client.post(
            f"/api/incidents/{inc1['id']}/feedback",
            json={
                "feedback_type": "corrected_solution",
                "actual_root_cause": "SQLAlchemy QueuePool exhaustion",
                "corrected_solution": "Enabled PgBouncer transaction pooling and raised pool_size=25",
                "comments": "Verified in prod metrics",
            },
        )
        assert r_fix.status_code == 200
        assert r_fix.json()["status"] == "Resolved"
        assert r_fix.json()["resolution"]["verified"] is True
        assert r_fix.json()["resolution"]["retained_in_hindsight"] is True
        mock_retain.assert_called()

        # 4. Second similar incident recalls Inc 1
        mock_recall.return_value = {
            "success": True,
            "configured": True,
            "bank_id": "opsrecall-engineering",
            "results": [
                {
                    "id": "mem-1",
                    "document_id": inc1["id"],
                    "text": "INCIDENT_ID: INC-2026-0001 | CONFIRMED_ROOT_CAUSE: SQLAlchemy QueuePool exhaustion",
                    "type": "experience",
                    "score": 0.94,
                    "tags": ["checkout-service"],
                    "entities": ["PostgreSQL"],
                    "metadata": {"incident_id": inc1["id"]},
                }
            ],
            "count": 1,
        }
        mock_analyze.return_value = MOCK_LLM_RESULT_WITH_MEMORY

        r2 = client.post(
            "/api/incidents",
            json={
                "title": "Database connection timeout in billing-service",
                "service": "billing-service",
                "environment": "production",
                "severity": "High",
                "raw_log": "2026-12-16T16:04:11Z ERROR QueuePool limit of size 10 overflow 0 reached",
                "auto_analyze": True,
                "use_memory": True,
            },
        )
        assert r2.status_code == 201
        inc2 = r2.json()["incident"]
        assert r2.json()["analysis"]["confidence"] == 0.91
        assert len(r2.json()["analysis"]["recalled_memories"]) == 1

        # 5. Analytics overview reflects both incidents accurately
        r_analytics = client.get("/api/analytics/overview")
        assert r_analytics.status_code == 200
        kpis = r_analytics.json()["kpis"]
        assert kpis["total_incidents"] == 2
        assert kpis["resolved_incidents"] == 1
        assert kpis["active_incidents"] == 1


def test_file_upload_validation(client):
    # Invalid extension
    r_bad_ext = client.post(
        "/api/incidents/upload",
        data={"title": "Invalid file", "service": "api", "auto_analyze": "false"},
        files={"file": ("malware.exe", b"binary", "application/octet-stream")},
    )
    assert r_bad_ext.status_code == 400

    # Empty file
    r_empty = client.post(
        "/api/incidents/upload",
        data={"title": "Empty log", "service": "api", "auto_analyze": "false"},
        files={"file": ("empty.log", b"", "text/plain")},
    )
    assert r_empty.status_code == 400

    # Valid .log upload with secret redaction
    r_ok = client.post(
        "/api/incidents/upload",
        data={"title": "Redis crash upload", "service": "session-gateway", "auto_analyze": "false"},
        files={"file": ("redis.log", b"ERROR ECONNREFUSED redis://user:Secret99@localhost:6379/0", "text/plain")},
    )
    assert r_ok.status_code == 201
    inc = r_ok.json()["incident"]
    assert "Secret99" not in inc["sanitized_log"]
    assert "Secret99" in inc["raw_log"]


def test_external_llm_failure_handled_gracefully(client):
    r = client.post(
        "/api/incidents",
        json={
            "title": "Test unconfigured LLM",
            "service": "auth-service",
            "raw_log": "ERROR TokenExpiredError",
            "auto_analyze": False,
        },
    )
    assert r.status_code == 201
    inc_id = r.json()["incident"]["id"]

    with patch("app.agents.incident_agent.llm_analyzer.analyze", side_effect=RuntimeError("GROQ_API_KEY is not configured.")):
        r_analyze = client.post(f"/api/incidents/{inc_id}/analyze", json={"use_memory": False})
        assert r_analyze.status_code == 503
        assert "GROQ_API_KEY" in r_analyze.json()["detail"]


def test_memory_endpoints_with_mocked_hindsight(client):
    with (
        patch("app.routes.memory.hindsight_service.retain") as m_ret,
        patch("app.routes.memory.hindsight_service.recall") as m_rec,
        patch("app.routes.memory.hindsight_service.reflect") as m_ref,
        patch("app.routes.memory.hindsight_service.health_check") as m_hc,
        patch("app.routes.memory.hindsight_service.list_memories") as m_lm,
    ):
        m_ret.return_value = {"success": True, "configured": True, "bank_id": "opsrecall-engineering", "items_count": 1}
        m_rec.return_value = {"success": True, "configured": True, "bank_id": "opsrecall-engineering", "results": [], "count": 0}
        m_ref.return_value = {"success": True, "configured": True, "bank_id": "opsrecall-engineering", "text": "Recurring DB pool issues.", "based_on": []}
        m_hc.return_value = {"connected": True, "configured": True, "bank_id": "opsrecall-engineering", "base_url": "https://api.hindsight.vectorize.io", "message": "OK"}
        m_lm.return_value = {"success": True, "configured": True, "bank_id": "opsrecall-engineering", "items": [], "total": 0}

        assert client.post("/api/memory/retain", json={"content": "Test verified lesson"}).json()["success"] is True
        assert client.post("/api/memory/recall", json={"query": "database timeout"}).json()["success"] is True
        assert "Recurring DB pool" in client.post("/api/memory/reflect", json={"query": "summarize"}).json()["data"]["text"]
        assert client.get("/api/memory/history").status_code == 200
