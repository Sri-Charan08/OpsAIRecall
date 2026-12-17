# Hindsight Memory Integration (`opsrecall-engineering`)

OpsRecall uses the official `hindsight-client` Python SDK (`backend/app/services/hindsight_service.py`) connected to a dedicated memory bank named `opsrecall-engineering` (configurable via `HINDSIGHT_BANK_ID`).

## Why Hindsight Instead of Static RAG or SQLite Lookup?

- **TEMPR Multi-Strategy Retrieval:** Combines semantic vector search, BM25 keyword search, entity graph traversal, and temporal ranking across incident histories.
- **Separation of Truth:** Relational SQL stores incident tickets and workflow state; Hindsight stores experiential engineering memory (`world`, `experience`, `observation` memory units).
- **No Unverified Pollution:** Failed AI attempts are tagged `failed_attempt` and never promoted as verified fixes. Only developer-confirmed (`solution_worked` or `corrected_solution`) resolutions are retained with `verified_resolution` context.

## Core Operations Implemented

### 1. Bank Provisioning (`ensure_bank`)
Calls `client.get_bank_config(bank_id)` or `client.create_bank(...)` with a dedicated engineering mission and balanced disposition (`skepticism=4`, `literalism=4`, `empathy=3`, `enable_observations=True`).

### 2. RETAIN (`HindsightService.retain` / `POST /api/memory/retain`)
Triggered automatically when a developer confirms a root cause and solution via `/api/incidents/{id}/feedback` or `/api/incidents/{id}/resolve`.
Stores structured fields:
- `INCIDENT_ID`, `TIMESTAMP`, `STATUS`, `RESOLUTION_OUTCOME`
- `SERVICE`, `ENVIRONMENT`, `ERROR_CATEGORY`, `ERROR_SIGNATURE`
- `CONFIRMED_ROOT_CAUSE`, `RESOLUTION_STEPS`, `DEVELOPER_FEEDBACK`

### 3. RECALL (`HindsightService.recall` / `POST /api/memory/recall`)
Triggered automatically during incident analysis (`use_memory=True`) and on `/api/incidents/{id}/similar`.
Queries Hindsight with service, environment, error signature, exceptions, technologies, and key error lines. Returned memories (`RecallResult`) are injected into the Groq prompt with explicit instructions not to fabricate matches if none are returned.

### 4. REFLECT (`HindsightService.reflect` / `POST /api/memory/reflect`)
Synthesizes recurring cross-service failure patterns, common root causes, and historical remediation playbooks across accumulated Hindsight memories (`include_facts=True`).
