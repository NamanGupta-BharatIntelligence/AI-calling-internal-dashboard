import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { UUID } from "@/lib/backend";
import { COOKIE, readSession } from "@/lib/session";

const error = (status: number, error: string) => Response.json({ success: false, error }, { status });

// Charge one play per ticket. Browser range requests reuse it for the same session and call.
async function recording(req: Request) {
  const base = process.env.CAMPAIGN_API_URL?.replace(/\/$/, "");
  const key = process.env.CAMPAIGN_API_KEY;
  const secret = process.env.AUTH_SECRET;
  if (!base || !key || !secret) return error(503, "Recording access is not configured");
  const sid = await readSession((await cookies()).get(COOKIE)?.value, secret);
  if (!sid) return error(401, "Not signed in");
  const params = new URL(req.url).searchParams;
  const id = params.get("call") ?? "";
  const profile = params.get("profile") ?? "";
  if (!UUID.test(id) || !UUID.test(profile)) return error(400, "Invalid profile or call");
  const sign = (expires: string) => createHmac("sha256", secret)
    .update(["recording", sid, profile, id, expires].join(":")).digest("hex");

  if (req.method === "POST") {
    const auth = process.env.DASHBOARD_AUTH_URL || base + "/dashboard-auth";
    const gate = await fetch(auth, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "play", key: sid }), cache: "no-store" }).catch(() => null);
    if (gate?.status === 429) return error(429, "Too many recordings played this hour. Try again later.");
    if (!gate?.ok || !(await gate.json().catch(() => null))?.success) return error(502, "Recording access check failed");
    const expires = String(Date.now() + 3600000);
    const query = new URLSearchParams({ call: id, profile, expires, ticket: sign(expires) });
    return Response.json({ url: "/api/recording?" + query }, { headers: { "Cache-Control": "no-store" } });
  }

  const expires = params.get("expires") ?? "";
  const ticket = params.get("ticket") ?? "";
  if (!/^\d{13}$/.test(expires) || Number(expires) <= Date.now() || !/^[a-f0-9]{64}$/.test(ticket)
      || !timingSafeEqual(Buffer.from(sign(expires)), Buffer.from(ticket))) return error(403, "Playback expired");
  const headers = new Headers({ "X-API-Key": key });
  const range = req.headers.get("Range");
  if (range) headers.set("Range", range);
  const up = await fetch(base + "/profiles/" + profile + "/recordings/" + id,
    { headers, cache: "no-store", signal: req.signal }).catch(() => null);
  if (!up) return error(502, "Recording service unavailable");
  const out = new Headers({ "Cache-Control": "private, no-store" });
  for (const name of ["Content-Type", "Content-Length", "Accept-Ranges", "Content-Range"]) {
    const value = up.headers.get(name);
    if (value) out.set(name, value);
  }
  return new Response(up.body, { status: up.status, headers: out });
}

export { recording as GET, recording as POST };
