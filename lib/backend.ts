// Server-side only: forwards campaign calls to the FastAPI backend with the shared key, so the key never reaches the browser.
import { cookies } from "next/headers";
import { COOKIE, readSession } from "@/lib/session";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const badId = () => Response.json({ success: false, error: "Bad campaign id" }, { status: 400 });

export async function forward(path: string, init: { method: string; json?: unknown; form?: FormData; download?: boolean; signal?: AbortSignal }): Promise<Response> {
  const base = process.env.CAMPAIGN_API_URL, key = process.env.CAMPAIGN_API_KEY;
  if (!base || !key) return Response.json({ success: false, error: "Campaigns are not configured (CAMPAIGN_API_URL, CAMPAIGN_API_KEY)" }, { status: 500 });
  if (!(await readSession((await cookies()).get(COOKIE)?.value, process.env.AUTH_SECRET))) return Response.json({ success: false, error: "Not signed in" }, { status: 401 });

  const headers: Record<string, string> = { "X-API-Key": key };
  if (init.json !== undefined) headers["Content-Type"] = "application/json";
  try {
    const up = await fetch(base.replace(/\/$/, "") + path, { method: init.method, headers, body: init.form ?? (init.json !== undefined ? JSON.stringify(init.json) : undefined), cache: "no-store", signal: init.signal });
    if (init.download) {
      const downloadHeaders = new Headers({ "Cache-Control": "private, no-store" });
      for (const name of ["Content-Type", "Content-Disposition", "X-Profile-Recording-Errors"]) {
        const value = up.headers.get(name);
        if (value) downloadHeaders.set(name, value);
      }
      return new Response(up.body, { status: up.status, headers: downloadHeaders });
    }
    return new Response(await up.text(), { status: up.status, headers: { "Content-Type": up.headers.get("Content-Type") || "application/json" } });
  } catch (e) {
    return Response.json({ success: false, error: e instanceof Error ? `Backend unreachable: ${e.message}` : "Backend unreachable" }, { status: 502 });
  }
}
