# Wage Map Dashboard

Next.js (App Router) dashboard for the Sarvam wage-map calling project. Data comes from the Supabase edge function `dashboard-api`, called through the server proxy `app/api/dashboard/route.ts`.

Screens: Insights (`/`), Versions (`/versions`), People (`/people`), Campaigns (`/campaigns`).

## Run
    cp .env.example .env.local
    npm install
    npm run dev

## Deploy (Vercel)
Set env var `DASHBOARD_API_URL` (see `.env.example`), then deploy.

## Versions screen
Each profile is credited to the experiment of its latest tagged, non-duplicate call. A field is a non-empty column of `worker_details` / `contractor_details` (plus keys in `survey_data`). Backed by SQL function `dashboard_versions()` and edge-function action `versions`.

## Campaigns
Upload a CSV, review the preview, pick the agent and schedule, launch on Sarvam, then pause/resume/cancel. The browser only talks to `/api/campaigns/*` (Next route handlers), which add the `X-API-Key` and forward to the FastAPI backend (`sarvam-backend`). Set `CAMPAIGN_API_URL` and `CAMPAIGN_API_KEY` (same value as the backend's `CAMPAIGN_API_KEY`).

Agent id, version, name and prompt are typed in (or copied from an earlier experiment): Sarvam has no API-key endpoint to list agents. Launching a large list runs inside one request, so on a host with a short function timeout (Vercel) keep lists small or raise the limit.

To serve the existing screens from the same backend instead of Supabase, set `DASHBOARD_API_URL=<backend>/dashboard-api` and `DASHBOARD_AUTH_URL=<backend>/dashboard-auth`.
