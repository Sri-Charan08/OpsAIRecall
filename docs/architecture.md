# OpsRecall Architecture

## Overview

OpsRecall separates **transactional operational state** (relational SQLite/PostgreSQL via SQLAlchemy) from **long-term experiential engineering memory** (Hindsight by Vectorize).

```mermaid
flowchart LR
    UI["React + TypeScript Dashboard (Vite)"] -->|"REST JSON / Multipart"| API["FastAPI Backend"]
    API -->|"Parse & Redact Secrets"| LP["Log Analysis Engine"]
    API -->|"Persist Incidents, Analyses, Feedback"| DB["SQLAlchemy (SQLite / PostgreSQL)"]
    API -->|"Orchestrate Workflow"| AGENT["Incident Response Agent"]
    AGENT -->|"RECALL / RETAIN / REFLECT"| HS["Hindsight Memory Engine (opsrecall-engineering)"]
    AGENT -->|"Structured JSON Diagnostics"| LLM["Groq LLM API"]
```

## Core Layers

1. **Frontend (`frontend/src/`)**
   - React 19, TypeScript, Vite, Tailwind CSS, Recharts, Lucide React, React Router, Axios.
   - 9 pages: Command Center (`Dashboard`), `Incidents`, `IncidentDetails`, `AIAnalysis` (Baseline vs Hindsight), `ResolutionCopilot`, `MemoryExplorer`, `Analytics`, `LearningHistory`, and `Settings`.
2. **Backend API (`backend/app/routes/`)**
   - REST endpoints with Pydantic v2 validation, CORS controls, and centralized error handling.
   - Audit logging into `ActivityLog` for every incident, recall, feedback, and resolution event.
3. **Log Analysis Engine (`backend/app/services/log_parser.py`)**
   - Multi-format parser supporting Python, Java, Node.js, PostgreSQL, MySQL, Redis, Docker, and HTTP logs.
   - Redacts passwords, DB connection URLs, Bearer tokens, JWTs, API keys, and private keys before external transmission while preserving the original raw log in the relational database.
4. **Incident Response Agent (`backend/app/agents/incident_agent.py`)**
   - Coordinates log sanitization, Hindsight `RECALL`, Groq LLM structured JSON analysis, developer feedback verification, Hindsight `RETAIN`, and `REFLECT`.
5. **Security Guardrails (`backend/app/utils/security.py`)**
   - Secret redaction, file extension (`.log`, `.txt`) & size (2 MB) enforcement, tenant scoping (`tenant_id`), and strict human-in-the-loop recommendations (never executes autonomous production commands).
