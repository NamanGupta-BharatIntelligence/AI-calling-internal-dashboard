export const SEGMENTS: Record<string, { label: string; hint: string; cls: string }> = {
  not_called: { label: "Not called yet", hint: "Profile exists, no attempt", cls: "bg-stone-100 text-stone-600" },
  never_connected: { label: "Never connected", hint: "Busy, failed or no answer", cls: "bg-rose-50 text-rose-700" },
  hung_up: { label: "Left within 30s", hint: "Best call: picked up, left in seconds", cls: "bg-amber-50 text-amber-700" },
  short_call: { label: "Short talk (30s–3 min)", hint: "Best call: talked, dropped early", cls: "bg-sky-50 text-sky-700" },
  completed: { label: "Long talk (3 min+)", hint: "Best call: talked 3 minutes or more", cls: "bg-emerald-50 text-emerald-800" },
  connected_no_duration: { label: "Connected, no length", hint: "Older calls without a duration", cls: "bg-stone-100 text-stone-600" },
};
export const PALETTE = ["#0f766e", "#44403c", "#d97706", "#a8a29e", "#0284c7", "#9f1239", "#d6d3d1"];
