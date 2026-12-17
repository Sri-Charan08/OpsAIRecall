"""Real Hindsight integration tests.

Run only when a live Hindsight instance and credentials are configured in .env:
    pytest -m integration
"""

import pytest

from app.services.hindsight_service import hindsight_service

pytestmark = pytest.mark.integration


def test_real_hindsight_retain_recall_reflect():
    if not hindsight_service.is_configured:
        pytest.skip("Hindsight API credentials not configured in .env; skipping live integration test.")

    health = hindsight_service.health_check()
    if not health.get("connected"):
        pytest.skip(f"Hindsight instance unreachable: {health.get('message')}")

    retain_res = hindsight_service.retain(
        content=(
            "INCIDENT_ID: INC-TEST-0001 | SERVICE: test-checkout | "
            "ERROR_SIGNATURE: db_connection_pool_exhaustion | "
            "CONFIRMED_ROOT_CAUSE: Unclosed SQLAlchemy sessions | "
            "RESOLUTION_STEPS: Added context manager session cleanup and PgBouncer."
        ),
        context="integration_test",
        document_id="INC-TEST-0001",
        tags=["integration-test", "db_connection_pool_exhaustion"],
    )
    assert retain_res["success"] is True

    recall_res = hindsight_service.recall(query="SQLAlchemy sessions pool exhaustion test-checkout")
    assert recall_res["success"] is True
    assert len(recall_res["results"]) >= 1

    reflect_res = hindsight_service.reflect(query="What caused test-checkout database failures?")
    assert reflect_res["success"] is True
    assert len(reflect_res["text"]) > 0
