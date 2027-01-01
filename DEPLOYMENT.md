# Spend It Right — Production Deployment Guide (Render + Vercel)

This guide is tailored specifically to **this repository's** architecture, files, dependencies, ML artifacts, and database configuration.

> **Important Repository Layout Check:** On your local machine, the extracted folder is nested as `spend_it_right-main/spend_it_right-main/`. When you push to GitHub:
> - **Recommended:** Push the **inner** `spend_it_right-main/` folder as your GitHub repo root (so `backend/`, `frontend/`, `render.yaml`, `README.md`, and `DEPLOYMENT.md` are at the top level).
> - If your GitHub repo contains the extra outer `spend_it_right-main/` folder, prepend `spend_it_right-main/` to every `Root Directory` path below (e.g., `spend_it_right-main/backend` and `spend_it_right-main/frontend`).

---

## 1. Architecture & Entry Points

```text
Browser
  └── Vercel (Static React + Vite SPA)
        │  Frontend Root: frontend/
        │  SPA Rewrite: frontend/vercel.json
        │  Env Var: VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api
        ▼
  HTTPS REST API (CORS validated by ALLOWED_ORIGINS / ALLOWED_ORIGIN_REGEX)
        │
        ▼
Render Web Service (Python FastAPI)
  ├── Backend Root: backend/
  ├── Entry Point: app.main:app (backend/app/main.py)
  ├── Start Command: uvicorn app.main:app --host 0.0.0.0 --port $PORT
  ├── Health Check: /api/health
  ├── ML Artifacts: backend/app/ml/artifacts/{influencer_models.joblib, metrics.json}
  │     └── Source Dataset: backend/app/ml/data/synthetic_campaign_outcomes.csv
  ├── SciPy Optimizer: backend/app/services/optimizer.py (SLSQP)
  ├── 3 AI Agents + Decision Engine: backend/app/agents/
  ├── AI Campaign Co-Pilot: backend/app/services/copilot.py (optional Gemini/OpenAI)
  └── Database: SQLite (default, ephemeral on Render Free) or PostgreSQL (recommended for persistence)
```

---

## 2. Repository Pre-Deployment Audit Summary

| Area | Finding | Production Solution Applied |
|---|---|---|
| **Backend entry point** | `backend/app/main.py` (`app`) | Runs with `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| **Frontend entry point** | `frontend/src/main.jsx` → Vite outputs `frontend/dist/` | Standard Vite static build on Vercel |
| **Hardcoded local URLs** | `frontend/vite.config.js` dev proxy targets `http://127.0.0.1:8000` (dev-only). `frontend/src/services/api.js` uses `import.meta.env.VITE_API_BASE_URL \|\| '/api'`. | Zero hardcoded localhost URLs in production bundle. Added trailing-slash trimming & `30s` timeout in `api.js` for Render cold starts. |
| **CORS** | `ALLOWED_ORIGINS` defaulted to localhost only; trailing `/` breaks origin match | `backend/app/main.py` now strips trailing slashes and supports optional `ALLOWED_ORIGIN_REGEX` (for Vercel preview URLs). |
| **ML Artifacts** | `influencer_models.joblib` (769 KB) trained locally on Python 3.14 (`scikit-learn 1.10.0`, `numpy 2.6.0`, `pandas 3.1.2`) | `render.yaml` runs `python -m app.ml.train` during Render build (matching Render's exact Python 3.12 & package versions), and `predictor.py` auto-retrains safely if `joblib.load()` ever hits a version mismatch. |
| **Database** | `sqlite:///./spend_it_right.db` (ignored in `.gitignore`) | `database.py` creates tables, runs migrations, seeds demo data on startup, normalizes `postgres://` → `postgresql://`, and ensures parent directories exist for disk-mounted SQLite paths. |
| **Dependencies** | `backend/requirements.txt` pins FastAPI, Uvicorn, SQLAlchemy, Pydantic, Pandas, NumPy, Scikit-learn, SciPy, Joblib, HTTPX | All compatible with Render Python 3.12. |
| **SPA Deep Links** | React Router routes (`/campaigns/1`, `/influencers`, `/ai-agents`, `/budget-optimizer`, `/copilot`) | Added `frontend/vercel.json` rewrite rule (`/(.*)` → `/index.html`). |
| **Secrets** | No API keys in frontend; `.env` files ignored in `.gitignore` | Optional `GEMINI_API_KEY` / `OPENAI_API_KEY` remain strictly backend-only. |

---

## 3. Database Persistence on Render (Critical)

**Do NOT assume SQLite is persistent on Render Free Tier.**

- Render Free Web Services use an **ephemeral filesystem**. Whenever the service redeploys, restarts, or spins down after 15 minutes of inactivity, `spend_it_right.db` is wiped and recreated from `seed_demo_data()` (6 demo campaigns, 8 demo creators, 6 trend points, 4 insights).
- That is fine for a **quick demo**, as the app starts cleanly with zero manual DB steps.
- For **real persistent user-created campaigns**, choose one of these two options:

### Option A — Render PostgreSQL (Recommended for production)
1. In Render, create **New → PostgreSQL** and copy the **Internal Database URL**.
2. Add `psycopg2-binary>=2.9.9` to `backend/requirements.txt`.
3. Set `DATABASE_URL` in Render's Web Service environment variables to the PostgreSQL URL (`database.py` automatically converts `postgres://` to `postgresql://` for SQLAlchemy 2.x).
4. Note: `database.py`'s SQLite-only `PRAGMA table_info` migrations are safely skipped for Postgres, and `Base.metadata.create_all(bind=engine)` creates all tables with the full Phase 3 & Phase 4 schema automatically.

### Option B — Render Persistent Disk (Paid Starter plan+)
1. Attach a Persistent Disk mounted at `/var/data` (1 GB is plenty).
2. Set `DATABASE_URL=sqlite:////var/data/spend_it_right.db` (note the **four** slashes for an absolute path).
3. `database.py` automatically ensures `/var/data` exists and preserves your SQLite database across deploys and restarts.

---

## 4. Files Created / Updated for Deployment

- `render.yaml` — Declarative Render Blueprint for the FastAPI backend (`rootDir: backend`, build command including `python -m app.ml.train`, start command, health check `/api/health`, Python `3.12.7`).
- `frontend/vercel.json` — Vercel SPA rewrite (`/(.*)` → `/index.html`) and basic security headers.
- `backend/app/main.py` — Trailing-slash normalization on `ALLOWED_ORIGINS` + optional `ALLOWED_ORIGIN_REGEX`.
- `backend/app/database.py` — `postgres://` → `postgresql://` normalization + automatic parent directory creation for SQLite paths.
- `backend/app/ml/predictor.py` — Graceful fallback retrain if `joblib.load()` encounters a cross-version pickle mismatch.
- `frontend/src/services/api.js` — Trailing-slash normalization on `VITE_API_BASE_URL` + `30s` timeout for Render cold starts.
- `backend/.env.example` — Documents `ALLOWED_ORIGIN_REGEX` alongside existing optional LLM keys.

---

## 5. Step-by-Step Backend Deployment on Render

### Method 1: Manual Web Service (Simplest)
1. Push the project to a GitHub repository.
2. Go to [Render Dashboard](https://dashboard.render.com) → **New → Web Service**.
3. Connect your GitHub repository.
4. Configure:
   - **Name:** `spend-it-right-api`
   - **Runtime:** `Python 3`
   - **Root Directory:** `backend` *(or `spend_it_right-main/backend` if nested)*
   - **Build Command:**
     ```bash
     pip install --upgrade pip && pip install -r requirements.txt && python -m app.ml.train
     ```
   - **Start Command:**
     ```bash
     uvicorn app.main:app --host 0.0.0.0 --port $PORT
     ```
   - **Instance Type:** `Free` (note ~30–60s cold start & ephemeral SQLite)
   - **Health Check Path:** `/api/health` (under Advanced)
5. Add **Environment Variables** (see Section 7 below). Leave `ALLOWED_ORIGINS` as `http://localhost:5173` temporarily until Vercel gives you your frontend URL.
6. Click **Create Web Service** and wait for the build to complete.
7. Note your live backend URL, e.g. `https://spend-it-right-api.onrender.com`.

### Method 2: Blueprint (`render.yaml`)
1. Go to Render Dashboard → **New → Blueprint**.
2. Select your GitHub repository — Render detects `render.yaml` automatically.
3. Fill in prompted `sync: false` environment variables (`ALLOWED_ORIGINS`, optional LLM keys).
4. Click **Apply**.

---

## 6. Step-by-Step Frontend Deployment on Vercel

1. Go to [Vercel Dashboard](https://vercel.com/dashboard) → **Add New → Project**.
2. Import the **same** GitHub repository.
3. Configure:
   - **Framework Preset:** `Vite`
   - **Root Directory:** `frontend` *(or `spend_it_right-main/frontend` if nested)*
   - **Build Command:** `npm run build` *(auto-detected)*
   - **Output Directory:** `dist` *(auto-detected)*
   - **Install Command:** `npm install` *(auto-detected)*
4. Add **Environment Variable**:
   - **Key:** `VITE_API_BASE_URL`
   - **Value:** `https://spend-it-right-api.onrender.com/api` *(replace with your real Render URL; include `/api` and NO trailing slash)*
5. Click **Deploy**.
6. Copy your live Vercel URL, e.g. `https://spend-it-right.vercel.app`.

### Connect Backend CORS to Vercel (Required!)
1. Go back to **Render → your backend service → Environment**.
2. Update `ALLOWED_ORIGINS` to your exact Vercel URL (**no trailing slash**):
   ```text
   https://spend-it-right.vercel.app,http://localhost:5173
   ```
3. *(Optional)* To allow Vercel preview branch deployments, also set:
   ```text
   ALLOWED_ORIGIN_REGEX=^https://.*\.vercel\.app$
   ```
4. Save changes — Render automatically restarts the backend.

---

## 7. Exact Environment Variables Reference

### Backend (Render)

| Variable | Required | Example Value | Notes |
|---|---|---|---|
| `PYTHON_VERSION` | Recommended | `3.12.7` | Avoids bleeding-edge wheel issues |
| `APP_NAME` | No | `Spend It Right API` | Shown in `/docs` and `/api/health` |
| `APP_VERSION` | No | `0.2.0` | Shown in `/docs` and `/api/health` |
| `ENVIRONMENT` | Recommended | `production` | Reported in `/api/health` |
| `DATABASE_URL` | Yes | `sqlite:///./spend_it_right.db` | Ephemeral on Free tier; use Render Postgres or `/var/data/spend_it_right.db` for persistence |
| `ALLOWED_ORIGINS` | **Yes** | `https://your-app.vercel.app,http://localhost:5173` | Exact frontend origin(s), **no trailing slash** |
| `ALLOWED_ORIGIN_REGEX` | No | `^https://.*\.vercel\.app$` | Enables Vercel preview URLs safely |
| `GEMINI_API_KEY` | No | *(secret)* | Enables live Gemini narration in AI Co-Pilot |
| `GEMINI_MODEL` | No | `gemini-2.0-flash` | Gemini model name |
| `OPENAI_API_KEY` | No | *(secret)* | Fallback LLM if `GEMINI_API_KEY` is unset |
| `OPENAI_MODEL` | No | `gpt-4o-mini` | OpenAI model name |

### Frontend (Vercel)

| Variable | Required | Example Value | Notes |
|---|---|---|---|
| `VITE_API_BASE_URL` | **Yes** | `https://spend-it-right-api.onrender.com/api` | Must end with `/api`, **no trailing slash**. Trigger a Vercel **Redeploy** whenever you change this (Vite bakes `VITE_*` vars at build time). |

---

## 8. Post-Deployment Verification

Replace `<API>` with `https://spend-it-right-api.onrender.com` and run in PowerShell:

```powershell
# 1. Root & Health
Invoke-RestMethod "<API>/"
Invoke-RestMethod "<API>/api/health"

# 2. Dashboard, Campaigns, Influencers & ML Metrics
Invoke-RestMethod "<API>/api/dashboard/overview" | Select-Object data_source, kpis
Invoke-RestMethod "<API>/api/campaigns" | Measure-Object
Invoke-RestMethod "<API>/api/influencers" | Measure-Object
Invoke-RestMethod "<API>/api/ml/metrics" | Select-Object model_version, data_source, is_synthetic

# 3. ML Prediction
$predBody = @{ followers = 350000; avg_views = 120000; platform = "YouTube"; category = "Tech & AI" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "<API>/api/influencers/predict" -ContentType "application/json" -Body $predBody

# 4. All 3 AI Agents + Decision Engine
Invoke-RestMethod -Method Post -Uri "<API>/api/agents/run-all" -ContentType "application/json" -Body "{}" | Select-Object recommended_action, overall_confidence

# 5. SciPy Budget Optimizer
$optBody = @{ total_budget = 1000000; reserve_pct = 10 } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "<API>/api/optimizer/run" -ContentType "application/json" -Body $optBody | Select-Object status, allocated_total, reserve_budget, portfolio_risk_score

# 6. AI Campaign Co-Pilot
Invoke-RestMethod "<API>/api/copilot/status"
$chatBody = @{ message = "Which creator has the best predicted cost efficiency?" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "<API>/api/copilot/chat" -ContentType "application/json" -Body $chatBody | Select-Object intent, engine, answer
```

Then open your **Vercel URL** in a browser and verify:
1. Top/sidebar API badge shows **Online** (may take 30–60s on first load after Render sleep).
2. Refresh directly on `/campaigns`, `/influencers`, `/ai-agents`, `/budget-optimizer`, and `/copilot` (confirms `vercel.json` SPA routing works with no 404s).
3. Create a test campaign, run **All Agents**, run **Budget Optimizer**, and send a **Co-Pilot** message (`Reduce budget to ₹6 lakh`).

---

## 9. Troubleshooting Guide

| Symptom / Error | Likely Cause | Fix |
|---|---|---|
| **CORS error in browser console** (`No 'Access-Control-Allow-Origin' header`) | `ALLOWED_ORIGINS` missing your exact Vercel URL, has a typo, or backend hasn't redeployed | Set `ALLOWED_ORIGINS=https://<your-exact-app>.vercel.app` (no trailing slash) in Render and verify logs show restart. |
| **404 on browser refresh** (e.g., `/campaigns/1` or `/copilot`) | Missing `vercel.json` SPA rewrite or wrong Vercel Root Directory | Confirm `frontend/vercel.json` is committed and Vercel **Root Directory** is `frontend`. |
| **Frontend requests hit `https://your-app.vercel.app/api/...` instead of Render** | `VITE_API_BASE_URL` missing or changed without redeploying | Set `VITE_API_BASE_URL=https://<service>.onrender.com/api` in Vercel **and click Redeploy** (Vite reads env vars at build time). |
| **Double `/api/api/...` 404 errors** | Code appends `/campaigns` to `baseURL`, which should end in `/api` once | Ensure `VITE_API_BASE_URL` ends with a single `/api` (e.g., `https://.../api`). |
| **First request times out / shows `Offline`** | Render Free Tier cold start (~30–60s wake-up) | Wait ~30s and click retry/refresh; `api.js` already uses a 30s timeout and health auto-polls every 15s. |
| **Created campaigns vanish later** | Render Free Tier ephemeral filesystem reset SQLite | Upgrade to **Render PostgreSQL** (`DATABASE_URL` + `psycopg2-binary`) or a paid **Persistent Disk** (Section 3). |
| **`ModuleNotFoundError: No module named 'app'`** | Wrong Render Root Directory | Set Render **Root Directory** to `backend` (or `spend_it_right-main/backend` if nested). |
| **SciPy / scikit-learn wheel build fails on Render** | Python version too new for prebuilt wheels | Pin `PYTHON_VERSION=3.12.7` in Render env vars (already set in `render.yaml`). |
| **`joblib.load` pickle error on startup** | Artifact built with different local Python / sklearn version | Build command runs `python -m app.ml.train`, and `predictor.py` catches load errors and auto-retrains automatically. |
| **Render deploy fails health check** | Service didn't bind `$PORT` or `0.0.0.0` | Verify Start Command is exactly `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. |
| **Co-Pilot stays in `deterministic_fallback` mode** | Neither `GEMINI_API_KEY` nor `OPENAI_API_KEY` is set (or quota/key invalid) | Add a valid key in Render env vars; fallback mode works normally with zero API keys. |
| **Interactive Swagger docs** | Need to debug backend directly | Visit `https://<your-render-service>.onrender.com/docs`. |
