/* eslint-disable @typescript-eslint/no-explicit-any */
// Browser-side helper for the campaign proxy routes (/api/campaigns/*). Errors carry the backend's `details` list.
export class CampaignApiError extends Error {
  details: string[];
  constructor(message: string, details: string[] = []) { super(message); this.details = details; }
}

export async function capi(path: string, init: { method?: string; json?: unknown; form?: FormData } = {}): Promise<any> {
  const r = await fetch(`/api/campaigns${path}`, {
    method: init.method || "GET",
    headers: init.json !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init.form ?? (init.json !== undefined ? JSON.stringify(init.json) : undefined),
  });
  let j: any = {};
  try { j = await r.json(); } catch {}
  if (!r.ok || j.success === false) {
    const sarvam = j.sarvam_detail ? ` (${typeof j.sarvam_detail === "string" ? j.sarvam_detail : JSON.stringify(j.sarvam_detail)})` : "";
    throw new CampaignApiError((j.error || `Request failed (${r.status})`) + sarvam, Array.isArray(j.details) ? j.details : []);
  }
  return j;
}

// Colours for the campaign state shown to people: our own state first, Sarvam's live state when we have it.
export const STATE_CHIP: Record<string, string> = {
  draft: "bg-stone-100 text-stone-600",
  launching: "bg-sky-50 text-sky-700",
  failed: "bg-rose-50 text-rose-700",
  scheduled: "bg-sky-50 text-sky-700",
  active: "bg-emerald-50 text-emerald-800",
  launched: "bg-emerald-50 text-emerald-800",
  paused: "bg-amber-50 text-amber-700",
  ended: "bg-stone-100 text-stone-600",
  cancelled: "bg-rose-50 text-rose-700",
};
export const stateOf = (c: { status: string; sarvam_status?: string | null }) =>
  c.status === "launched" && c.sarvam_status ? c.sarvam_status : c.status;

// Telephony lines (/api/telephony-lines): the connection + caller number a campaign dials from.
export async function lapi(path = "", init: { method?: string; json?: unknown } = {}): Promise<any> {
  const r = await fetch(`/api/telephony-lines${path}`, {
    method: init.method || "GET",
    headers: init.json !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init.json !== undefined ? JSON.stringify(init.json) : undefined,
  });
  let j: any = {};
  try { j = await r.json(); } catch {}
  if (!r.ok || j.success === false) throw new CampaignApiError(j.error || `Request failed (${r.status})`, Array.isArray(j.details) ? j.details : []);
  return j;
}
