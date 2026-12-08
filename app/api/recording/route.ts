import { cookies } from "next/headers";
import { COOKIE, readSession } from "@/lib/session";

// Streams one call's recording from Sarvam. The Sarvam key stays on the server.
// The proxy already requires a login; this also needs the session id for the per-session play limit.
// Cache-Control is private: the browser keeps the audio, no shared cache (CDN) ever does.
export async function GET(req: Request) {
  const { SARVAM_API_KEY: key, SARVAM_ORG_ID: org, SARVAM_WORKSPACE_ID: ws, DASHBOARD_API_URL: api, DASHBOARD_AUTH_URL: auth, AUTH_SECRET: secret } = process.env;
  if (!key || !org || !ws || !api || !auth) return Response.json({ success: false, error: "Recordings are not configured" }, { status: 500 });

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

  // 3. Fetch the audio from Sarvam (GET .../recordings/{interaction_id}). The id contains "/" and ":", so encode it.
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

  return new Response(up.body, {
    headers: {
      "Content-Type": up.headers.get("Content-Type") || "audio/wav",
      ...(up.headers.get("Content-Length") ? { "Content-Length": up.headers.get("Content-Length")! } : {}),
      "Cache-Control": "private, max-age=86400",
    },
  });
}
