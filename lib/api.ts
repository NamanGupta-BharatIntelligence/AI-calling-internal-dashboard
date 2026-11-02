/* eslint-disable @typescript-eslint/no-explicit-any */
export async function api(payload: Record<string, unknown>): Promise<any> {
  const r = await fetch("/api/dashboard", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  let j: any = {};
  try { j = await r.json(); } catch {}
  if (j._preview && typeof window !== "undefined") window.dispatchEvent(new Event("preview-data"));   // answered by the local mock API
  if (!r.ok || j.success === false) throw new Error(j.error || `Request failed (${r.status})`);
  return j;
}
