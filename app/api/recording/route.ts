import { cookies } from "next/headers";
import { COOKIE, readSession } from "@/lib/session";

// Serves recordings from a private Supabase Storage bucket. On a cache miss, it
// retrieves the WAV from Sarvam once, stores it, then serves those bytes.
export async function GET(req: Request) {
  const key = process.env.SARVAM_API_KEY;
  const org = process.env.SARVAM_ORG_ID;
  const ws = process.env.SARVAM_WORKSPACE_ID;
  const campaignApi = process.env.CAMPAIGN_API_URL?.replace(/\/$/, "");
  const api = process.env.DASHBOARD_API_URL || (campaignApi ? `${campaignApi}/dashboard-api` : "");
  const auth = process.env.DASHBOARD_AUTH_URL || (campaignApi ? `${campaignApi}/dashboard-auth` : "");
  const secret = process.env.AUTH_SECRET;
  const storageUrl = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const storageKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.SUPABASE_RECORDINGS_BUCKET || "call-recordings";
  const canStore = Boolean(storageUrl && storageKey);
  const missing = [
    ["DASHBOARD_API_URL or CAMPAIGN_API_URL", api], ["DASHBOARD_AUTH_URL or CAMPAIGN_API_URL", auth], ["AUTH_SECRET", secret],
  ].filter(([, value]) => !value).map(([name]) => name);
  if (missing.length) return Response.json({ success: false, error: `Recording access is not configured. Missing: ${missing.join(", ")}` }, { status: 500 });
  const sid = await readSession((await cookies()).get(COOKIE)?.value, secret);
  if (!sid) return Response.json({ success: false, error: "Not signed in" }, { status: 401 });

  const id = new URL(req.url).searchParams.get("call") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ success: false, error: "Bad call id" }, { status: 400 });

  // 1. Which interaction and agent is this call?
  const ref = await fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "recording_ref", call_log_id: id }), cache: "no-store" })
    .then((r) => r.json()).catch(() => null);
  if (!ref?.success || !ref.interaction_id || !ref.app_id) return Response.json({ success: false, error: "Recording unavailable for this call" }, { status: 404 });

  // 2. Per-session limit on plays (counted in the database, so it holds across server instances).
  const gate = await fetch(auth, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "play", key: sid }), cache: "no-store" }).catch(() => null);
  if (gate?.status === 429) return Response.json({ success: false, error: "Too many recordings played this hour. Try again later." }, { status: 429 });
  if (!gate?.ok || !(await gate.json().catch(() => null))?.success) return Response.json({ success: false, error: "Recording access could not be checked. Try again later." }, { status: 502 });

  const storagePath = `calls/${id}.wav`;
  const encodedPath = storagePath.split("/").map(encodeURIComponent).join("/");
  const storageHeaders = canStore ? { apikey: storageKey!, Authorization: `Bearer ${storageKey!}` } : null;
  const cachedUrl = canStore ? `${storageUrl}/storage/v1/object/authenticated/${encodeURIComponent(bucket)}/${encodedPath}` : null;

  // Serve a previously cached file first. A missing object falls through to Sarvam.
  if (cachedUrl && storageHeaders) {
    try {
      const cached = await fetch(cachedUrl, { headers: storageHeaders, cache: "no-store" });
      if (cached.ok && cached.body) {
        return new Response(cached.body, {
          headers: {
            "Content-Type": cached.headers.get("Content-Type") || "audio/wav",
            ...(cached.headers.get("Content-Length") ? { "Content-Length": cached.headers.get("Content-Length")! } : {}),
            "Cache-Control": "private, no-store",
            "X-Recording-Cache": "HIT",
          },
        });
      }
    } catch (e) {
      console.error("Could not read cached recording from Supabase Storage", e);
    }
  }

  // Cache miss: fetch the audio from Sarvam. Its interaction_id contains a slash.
  const missingSarvam = [["SARVAM_API_KEY", key], ["SARVAM_ORG_ID", org], ["SARVAM_WORKSPACE_ID", ws]]
    .filter(([, value]) => !value).map(([name]) => name);
  if (!key || !org || !ws) return Response.json({ success: false, error: `Sarvam recording access is not configured. Missing: ${missingSarvam.join(", ")}` }, { status: 500 });
  const base = `https://apps.sarvam.ai/api/analytics/v1/${encodeURIComponent(org)}/${encodeURIComponent(ws)}/${encodeURIComponent(ref.app_id)}`;
  let up: Response;
  try {
    up = await fetch(`${base}/recordings/${encodeURIComponent(ref.interaction_id)}`, { headers: { "X-API-Key": key }, cache: "no-store" });
  } catch {
    return Response.json({ success: false, error: "Sarvam unreachable" }, { status: 502 });
  }
  if (up.status === 404) return Response.json({ success: false, error: "Recording not available (Sarvam has none for this call)" }, { status: 404 });
  if (up.status === 429) return Response.json({ success: false, error: `Sarvam is rate limiting. Try again in ${up.headers.get("Retry-After") ?? "a minute"} seconds.` }, { status: 429 });
  if (!up.ok || !up.body) return Response.json({ success: false, error: `Sarvam returned ${up.status}` }, { status: 502 });

  const audio = await up.arrayBuffer();
  const contentType = up.headers.get("Content-Type") || "audio/wav";
  let stored = false;
  if (storageUrl && storageHeaders) {
    try {
      const save = await fetch(`${storageUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`, {
        method: "POST",
        headers: { ...storageHeaders, "Content-Type": contentType, "x-upsert": "true", "cache-control": "31536000" },
        body: audio,
        cache: "no-store",
      });
      stored = save.ok;
      if (!stored) console.error("Could not cache recording in Supabase Storage", save.status, await save.text().catch(() => ""));
    } catch (e) {
      console.error("Could not cache recording in Supabase Storage", e);
    }
  }

  return new Response(audio, {
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(audio.byteLength),
      "Cache-Control": "private, no-store",
      "X-Recording-Cache": stored ? "STORED" : "STORE_FAILED",
    },
  });
}
