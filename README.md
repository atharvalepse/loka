# LOKA

**AI Political Intelligence & Public Sentiment Operating System** — your AI Chief Strategist, 24/7.
LOKA unifies public sentiment, constituency geography, citizen engagement, campaign strategy,
opposition/media intelligence, and a conversational **War Room** command center for Indian
politicians — across Instagram, Facebook, X, and ground intelligence.

> _Formerly CivicPulse; rebranded and evolving into a six-pillar intelligence OS
> (Pulse · Geography · Engagement · Strategy · Intelligence · War Room)._

> Architecture in one line: a **Celery worker** does ALL external fetching on a schedule and
> writes pre-computed aggregates to **Postgres + Redis**; the **dashboard reads only from our DB**,
> never from Meta/X on page load. See [`CLAUDE.md`](CLAUDE.md) and [`docs/BUILD_PLAN.md`](docs/BUILD_PLAN.md).

Current status: Phase 1–3 dashboard (sentiment, geo, crisis, trends, AI brief) shipped under the
former CivicPulse name; LOKA rebrand + six-pillar evolution in progress.

---

## Run locally from a fresh clone (< 10 minutes, no Docker)

Prereqs already on this machine: **Python 3.11**, **Node 18+**, **PostgreSQL 17** (client+server),
**PowerShell**. Docker is intentionally not used locally.

### 1. Provision the native stack (Postgres cluster + Redis)
```powershell
pwsh infra/scripts/start-dev.ps1
```
This creates an isolated Postgres cluster in `tools/pgdata` on **port 5433** (no password prompt,
does not touch your system PostgreSQL), downloads a portable Redis, starts both, and writes a `.env`
with a fresh `FERNET_KEY`. (If Redis can't auto-download, install [Memurai](https://www.memurai.com)
or drop `redis-server.exe` into `tools/redis/` and re-run.)

### 2. Backend
```powershell
python -m venv backend/.venv
backend/.venv/Scripts/Activate.ps1
pip install -e "backend[dev]"

cd backend
alembic upgrade head                         # creates all 5 tables
uvicorn app.main:app --reload --port 8000    # http://localhost:8000/health  → {"status":"ok"}
```

**Seed demo data (so the dashboard is full of realistic content, offline):**
```powershell
python -m app.scripts.seed_demo
# -> Seeded politician id=1 'Demo Netaji' | buckets=97 | current-hour spike=True ...
```
This creates 8 days of mentions + post metrics and a current-hour negative spike (which
fires one Fake FCM push). `USE_FAKE_CLIENTS=true` means no real API keys are needed.

In two more terminals (from `backend/`, venv active) start the worker + scheduler to keep
ingesting on a 30-minute cadence (uses the Fake Meta client in demo mode):
```powershell
celery -A app.workers.celery_app:celery_app worker --pool=solo -l info   # --pool=solo on Windows
celery -A app.workers.celery_app:celery_app beat -l info
```

### 3. Frontend
```powershell
cd frontend
npm install
npm run dev            # http://localhost:5173
```
Open http://localhost:5173 — the **Command Center** shows a live sentiment gauge, 24h trend,
counts, and a red spike banner; **Your Identity** shows top posts + audience-by-city; **Crisis
& DMs** shows the active spike. Public Voice / Trends / AI Brief are stubs (WP9/WP11).

---

## Verify WP1
```powershell
# backend tests (DB tests auto-skip if Postgres is down)
cd backend; pytest -q

# lint / format / types
ruff check . ; black --check . ; mypy app

# frontend production build
cd ../frontend; npm run build
```

## Project layout
See [`docs/BUILD_PLAN.md`](docs/BUILD_PLAN.md) for the full monorepo layout and the WP1–WP11 plan.

## Environment variables
Every variable is documented in [`.env.example`](.env.example). Never commit a real `.env`.
Secrets (`meta_token`, API keys) are encrypted at rest (Fernet) and scrubbed from logs.

## Stopping the local stack
```powershell
pwsh infra/scripts/start-dev.ps1 -Stop
```
