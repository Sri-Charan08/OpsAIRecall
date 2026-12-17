"""Unit tests for the OpsRecall multi-format log analysis and redaction engine."""

from app.services.log_parser import parse_logs


def test_postgresql_log_parsing_and_credential_redaction():
    raw = (
        "2026-12-16T14:12:03.112Z ERROR [checkout-service] sqlalchemy.exc.TimeoutError: "
        "QueuePool limit of size 10 overflow 5 reached, connection timed out\n"
        "2026-12-16T14:12:04.000Z WARN DATABASE_URL=postgresql://admin:SuperSecret99@db.prod:5432/orders\n"
        "2026-12-16T14:12:05.000Z ERROR [checkout-service] sqlalchemy.exc.TimeoutError: "
        "QueuePool limit of size 10 overflow 5 reached, connection timed out\n"
        "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NSJ9.abc123def456\n"
    )
    parsed = parse_logs(raw, fallback_service="checkout-service")

    assert "SuperSecret99" not in parsed["sanitized_log"]
    assert "[REDACTED]" in parsed["sanitized_log"]
    assert "[REDACTED_TOKEN]" in parsed["sanitized_log"]
    assert parsed["redactions_applied"] >= 2
    assert parsed["error_signature"] == "db_connection_pool_exhaustion"
    assert "PostgreSQL" in parsed["detected_technologies"]
    assert len(parsed["timestamps"]) >= 3
    assert parsed["error_levels"].get("ERROR") == 2
    assert len(parsed["repeated_errors"]) >= 1


def test_java_and_docker_stack_trace_extraction():
    raw = (
        "2026-12-16T09:44:50.212Z SEVERE [analytics-worker] java.lang.OutOfMemoryError: Java heap space\n"
        "\tat com.opsrecall.export.CsvReportBuilder.serializeRows(CsvReportBuilder.java:144)\n"
        "2026-12-16T09:44:51.004Z ERROR Container exited with code 137 (OOMKilled)\n"
    )
    parsed = parse_logs(raw)
    assert parsed["error_signature"] == "java_heap_oom"
    assert "Java" in parsed["detected_technologies"]
    assert "Docker" in parsed["detected_technologies"]
    assert len(parsed["stack_traces"]) >= 1


def test_redis_and_node_parsing():
    raw = (
        "2026-12-16T11:32:18Z ERROR ioredis: ConnectionRefusedError: connect ECONNREFUSED 10.0.0.5:6379\n"
        "  at Object.<anonymous> (/srv/app/redis.js:12:4)\n"
        "2026-12-16T11:32:19Z ERROR redis://default:MySecret@redis:6379/0\n"
    )
    parsed = parse_logs(raw)
    assert parsed["error_signature"] == "redis_connection_refused"
    assert "Redis" in parsed["detected_technologies"]
    assert "Node.js" in parsed["detected_technologies"]
    assert "MySecret" not in parsed["sanitized_log"]


def test_empty_log_handled_gracefully():
    parsed = parse_logs("   ")
    assert parsed["line_count"] == 0
    assert parsed["error_signature"] == "unknown_empty_log"
