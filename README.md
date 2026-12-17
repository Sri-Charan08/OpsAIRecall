# OpsRecall — AI-Powered Incident Memory & Resolution Copilot

> **Hack With Hyderabad 4.0** | Theme: **AI Agents That Learn Using Hindsight**

OpsRecall is an enterprise-grade incident diagnosis and resolution copilot built with **FastAPI**, **React + TypeScript**, **Groq LLM**, and **Hindsight by Vectorize**. Unlike stateless chatbots that forget every outage once a ticket closes, OpsRecall remembers confirmed root causes, verified fixes, and failed remediation attempts across services so future incidents are resolved faster and with higher precision.

---

## Key Capabilities

- **Multi-Format Log Analysis Engine (`backend/app/services/log_parser.py`):** Parses Python, Java, Node.js, PostgreSQL, MySQL, Redis, Docker, and HTTP logs; extracts timestamps, error levels, stack traces, repeated lines, and normalized error signatures; redacts credentials before external AI/memory calls.
- **Persistent Hindsight Memory (`opsrecall-engineering`):** Genuine integration via `hindsight-client` supporting **RETAIN**, **RECALL**, and **REFLECT** without faking memory in local dictionaries or SQLite.
- **Structured Groq LLM Diagnosis:** Produces validated JSON diagnostics separating observed log evidence, AI hypotheses, and historical Hindsight references.
- **Baseline vs. Hindsight Side-by-Side Comparison:** Demonstrates generic recommendations (without memory) alongside memory-augmented recommendations (with Hindsight).
- **Human-in-the-Loop Feedback Loop:** Developers confirm `Solution Worked`, `Solution Failed`, or `Provide Corrected Solution`. Failed attempts are never treated as solved playbooks.
- **Enterprise Dark Navy Dashboard:** Command Center, Incident Management (`.log`/`.txt` upload), AI Diagnosis, Resolution Copilot, Memory Explorer, Analytics, Learning History, and Settings.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide React, React Router, Axios
- **Backend:** Python, FastAPI, Pydantic v2, SQLAlchemy 2, Uvicorn
- **AI & Memory:** Hindsight (`hindsight-client`), Groq API (`groq`)
- **Database:** SQLite (local development) / PostgreSQL (production via `DATABASE_URL`)
- **Deployment:** Docker, Docker Compose, Google Cloud Run

---

## Project Structure

```text
OpsRecall/
├── frontend/               # React + TypeScript + Vite dashboard
├── backend/
│   ├── app/
│   │   ├── main.py         # FastAPI entrypoint
│   │   ├── config.py       # Pydantic settings
│   │   ├── database.py     # SQLAlchemy setup
│   │   ├── models/         # Incident, Analysis, Resolution, Feedback, ActivityLog
│   │   ├── schemas/        # Pydantic v2 schemas
│   │   ├── routes/         # incidents, memory, analytics, health
│   │   ├── services/       # log_parser, hindsight_service, llm_analyzer
│   │   ├── agents/         # incident_agent orchestrator
│   │   └── utils/          # security, redaction, file validation, audit logging
│   ├── tests/              # Mocked unit/API tests + live Hindsight integration tests
│   └── requirements.txt
├── sample_data/            # 10 clearly labeled synthetic demo logs
├── scripts/                # Synthetic database seed script
├── docs/                   # architecture.md, hindsight_integration.md, demo_script.md
├── Dockerfile              # Production backend image (Cloud Run ready)
├── docker-compose.yml      # Postgres + Backend + Frontend stack
└── .env.example
```

---

## Local Development Setup (Windows & POSIX)

### Quick Start (Windows — 1-Click / 1-Command)

1. Double-click **`start.bat`** (or run `.\start.ps1` in PowerShell) from the `OpsRecall` folder.
   - Automatically creates `.env` from `.env.example` if missing, verifies dependencies, starts FastAPI (`:8000`) and Vite (`:5173`), and opens `http://127.0.0.1:5173` in your browser.
   - Optional flags:
     - `.\start.ps1 -Background` — keep servers running in background (stop anytime with `.\stop.ps1` or double-clicking `stop.bat`).
     - `.\start.ps1 -Seed` — initialize and seed the 10 synthetic demo incidents.
2. Convenience helper scripts:
   - `.\test.ps1` — run backend tests + frontend lint & build in one command (`.\test.ps1 -Integration` includes live Hindsight tests).
   - `.\reset-demo.ps1 -Seed` — reset the local SQLite database and re-seed synthetic demo incidents (omit `-Seed` for an empty database).

### 1. Configure Environment Variables

Copy `.env.example` to `.env` in the `OpsRecall/` root and set your keys:

```env
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=llama-3.3-70b-versatile
HINDSIGHT_BASE_URL=https://api.hindsight.vectorize.io
HINDSIGHT_API_KEY=your_hindsight_api_key
HINDSIGHT_BANK_ID=opsrecall-engineering
```

*(Or point `HINDSIGHT_BASE_URL=http://localhost:8888` for a self-hosted Hindsight server.)*

### 2. Start the Backend (FastAPI)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

API docs available at: `http://localhost:8000/docs`

### 3. (Optional) Seed Synthetic Demonstration Incidents

```powershell
cd backend
.\.venv\Scripts\python.exe ..\scripts\seed_data.py
```

All seeded records are explicitly flagged `is_synthetic=True` and labeled in the UI.

### 4. Start the Frontend (React + Vite)

```powershell
cd frontend
npm install
npm run dev
```

Frontend available at: `http://localhost:5173`

---

## API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/incidents` | Create incident from JSON + optional AI/Hindsight analysis |
| `POST` | `/api/incidents/upload` | Create incident from `.log` / `.txt` file upload |
| `GET` | `/api/incidents` | Search and filter incidents |
| `GET` | `/api/incidents/{id}` | Full incident details, logs, analyses, resolutions, timeline |
| `PUT` | `/api/incidents/{id}` | Update incident metadata or status |
| `POST` | `/api/incidents/{id}/analyze` | Run AI analysis (`use_memory: true \| false`) |
| `GET` | `/api/incidents/{id}/similar` | Recall similar historical incidents from Hindsight |
| `POST` | `/api/incidents/{id}/feedback` | Submit `solution_worked`, `solution_failed`, or `corrected_solution` |
| `POST` | `/api/incidents/{id}/resolve` | Confirm root cause, mark Resolved, retain in Hindsight |
| `POST` | `/api/memory/retain` | Direct Hindsight RETAIN |
| `POST` | `/api/memory/recall` | Direct Hindsight RECALL |
| `POST` | `/api/memory/reflect` | Direct Hindsight REFLECT |
| `GET` | `/api/memory/history` | List live Hindsight memory units and learning timeline |
| `GET` | `/api/analytics/overview` | Real-data KPIs and chart metrics |
| `GET` | `/api/health` | Database, Hindsight, and Groq health status |

---

## Running Automated Tests

### Unit & Mocked API Tests (no external API keys required)

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -m "not integration" -v
```

### Live Hindsight Integration Tests (requires configured Hindsight instance)

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -m integration -v
```

### Frontend Production Build Check

```powershell
cd frontend
npm run build
```

---

## Cloud Deployment

### Docker Compose (Full Stack + PostgreSQL)

```bash
docker compose up --build
```

### Google Cloud Run (Backend) + Managed PostgreSQL + Static Frontend

1. Build and push the root `Dockerfile` to Artifact Registry:
   ```bash
   gcloud builds submit --tag gcr.io/<PROJECT_ID>/opsrecall-backend .
   ```
2. Deploy to Cloud Run with Secret Manager / env vars (do **not** use local SQLite in Cloud Run; pass a managed PostgreSQL `DATABASE_URL`):
   ```bash
   gcloud run deploy opsrecall-backend \
     --image gcr.io/<PROJECT_ID>/opsrecall-backend \
     --platform managed \
     --region us-central1 \
     --allow-unauthenticated \
     --set-env-vars APP_ENV=production,HINDSIGHT_BASE_URL=https://api.hindsight.vectorize.io,HINDSIGHT_BANK_ID=opsrecall-engineering,CORS_ORIGINS=https://your-frontend-domain.com \
     --set-secrets DATABASE_URL=opsrecall-db-url:latest,GROQ_API_KEY=groq-api-key:latest,HINDSIGHT_API_KEY=hindsight-api-key:latest
   ```
3. Build `frontend/` with `VITE_API_BASE_URL=https://<cloud-run-url>` and host `frontend/dist/` on Firebase Hosting, Vercel, Cloudflare Pages, or Cloud Storage + CDN.

---

## Documentation

- [System Architecture](docs/architecture.md)
- [Hindsight Integration Details](docs/hindsight_integration.md)
- [Hackathon Judge Demo Script](docs/demo_script.md)
