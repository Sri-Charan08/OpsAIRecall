# OpsRecall Hackathon Judge Demo Script (2–3 Minutes)

## Narrative Arc
**WITHOUT MEMORY (Generic Troubleshooting) → VERIFIED LEARNING → WITH HINDSIGHT (Context-Aware Resolution)**

---

### Minute 0:00 – 0:30 | Command Center & Architecture
1. Open `http://localhost:5173` (**Command Center**).
2. Point out the live system status bar (Database, Groq LLM, Hindsight `opsrecall-engineering` bank) and real database-backed KPIs.

### Minute 0:30 – 1:15 | Interaction 1: First Production Incident
1. Go to **Incident Management** → Click **Report Incident**.
2. Select preset **1. PostgreSQL Pool Exhaustion (checkout-service)** (or upload `sample_data/01_postgresql_connection_timeout.log`).
3. Show that the raw log contains a database password (`DemoPass123!`), and once created, the **Sanitized (AI Safe)** tab automatically redacts it to `[REDACTED]` before any LLM or Hindsight call.
4. Show the initial AI diagnosis: because no prior DB timeout exists in memory yet, OpsRecall gives general troubleshooting hypotheses.
5. In the **Feedback Panel**, click **Provide Corrected Solution** (or **Solution Worked**) and confirm:
   - Root cause: `SQLAlchemy QueuePool exhaustion (pool_size=10, overflow=5)`
   - Solution: `Enabled PgBouncer transaction pooling and increased pool_size to 25`
6. Submit — Hindsight **RETAIN** stores this verified resolution in `opsrecall-engineering`.

### Minute 1:15 – 2:15 | Interaction 2: Similar Incident in Another Service
1. Go to **Incident Management** → **Report Incident**.
2. Select preset **2. Similar DB Timeout in billing-service**.
3. Open **AI Diagnosis** (`/ai-diagnosis`) and click **Compare Side-by-Side**:
   - **Left column (WITHOUT MEMORY / Baseline):** Generic advice ("check DB load, inspect network, review pool").
   - **Right column (WITH HINDSIGHT):** Hindsight **RECALL** surfaces the earlier `checkout-service` incident and confirmed PgBouncer + `pool_size` fix, producing a context-aware recommendation tailored to `billing-service`.

### Minute 2:15 – 3:00 | Memory Explorer & Learning History
1. Open **Memory Explorer** (`/memory`) to show the live Hindsight units stored in `opsrecall-engineering` and run a **Reflect** query.
2. Open **Learning History** (`/learning-history`) to show the full progression timeline across Interaction 1 → Retention → Interaction 2 → Recall → Reflection.
