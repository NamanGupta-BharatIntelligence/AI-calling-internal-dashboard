# Wage Map Dashboard

Next.js (App Router) dashboard for the Sarvam wage-map calling project. Data comes from the Supabase edge function `dashboard-api`, called through the server proxy `app/api/dashboard/route.ts`.

Screens: Insights (`/`), Versions (`/versions`), People (`/people`).

## Run
    cp .env.example .env.local
    npm install
    npm run dev

## Deploy (Vercel)
Set env var `DASHBOARD_API_URL` (see `.env.example`), then deploy.

## Versions screen
Each profile is credited to the experiment of its latest tagged, non-duplicate call. A field is a non-empty column of `worker_details` / `contractor_details` (plus keys in `survey_data`). Backed by SQL function `dashboard_versions()` and edge-function action `versions`.
