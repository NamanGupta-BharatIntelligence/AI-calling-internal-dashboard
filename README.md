# sarvam-inbound

Next.js (App Router) dashboard for the Sarvam inbound calling agent. Data comes from the Supabase edge function `dashboard-api`, called through the server proxy `app/api/dashboard/route.ts`.

Screens: Insights (`/`), Versions (`/versions`), People (`/people`), Campaigns (`/campaigns`).

## Inbound agent view

The visible dashboard currently shows only Insights and People for Sarvam app `wage-map-in-82625987-95c1`, across every version. Other pages redirect to Insights. The previous Insights and People implementations are preserved in `components/legacy/`; the other route files remain in place. Calls, rankings, People metrics, and the drawer's call history are scoped to this app's non-duplicate inbound calls. Date filters use India time.

The dashboard sends requests to `/api/inbound`, which fixes the app ID on the server and forwards them to the API-key-protected `/inbound-dashboard` route in `sarvam-backend`. Deploy that backend route before this dashboard. `CAMPAIGN_API_URL` and `CAMPAIGN_API_KEY` must be set; no new environment variables are needed.

Dashboard users can create reusable tags and add or remove them from a person in the profile drawer. Tags are stored in Postgres and included in People CSV exports. Apply the backend's `migrations/007_inbound_profile_tags.sql` before deploying this version.

**Download ZIP** in the profile drawer exports the open profile and its complete call history across agents and dates. The ZIP includes `profile-and-transcripts.txt` with the profile details and the transcript for each call where one was saved. It also contains complete profile-linked database rows and raw transcript data. Deploy the backend export route first and use the existing `CAMPAIGN_API_URL` and `CAMPAIGN_API_KEY`.

Open a profile and click **Send on WhatsApp**. Enter the recipient's number and the name of an approved utility template registered with language code `en` in WhatsApp Stack. Load the template, fill its numbered body fields, review the message, and confirm the recipient opted in. For an image template, upload the job card before sending. The dashboard displays the reference ID when Stack queues the message.

Apply the backend's `migrations/008_profile_job_cards.sql` before using this feature. **Upload job card** attaches each JPG or PNG up to 4 MB to the open profile. Choose a card from **Saved job cards** to preview it and reuse it in a later message. Set `TEAM_STORAGE_URL` and `TEAM_STORAGE_TOKEN` in the backend using the base URL and module token from the SuperApp maintainer. When you send the message, the backend uses the saved file ID to request a fresh five-minute download URL for WhatsApp Stack.

If neither Team Storage setting is present, the existing Supabase option uses `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`), and the private bucket named in `WHATSAPP_JOB_CARDS_BUCKET`. Use your storage retention process to remove uploaded files when no longer needed.

The backend uses the WhatsApp Stack Integration API. Set `WHATSAPP_STACK_API_URL` in the backend if Stack provides a different integration base URL, and `WHATSAPP_STACK_API_KEY` if it provides an API key.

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
