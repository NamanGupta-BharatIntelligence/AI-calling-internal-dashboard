import { useEffect, useState } from "react";
import { api } from "@/lib/api";

// Call outcome buckets. Percentages are always "of all call attempts". These are not the people follow-up
// segments in lib/segments.ts; those describe a person's best call, these describe one call.
export type BucketKey = "never_connected" | "hung_up" | "early_drop" | "no_data" | "partial" | "full" | "not_assessed";

export const BUCKETS: { key: BucketKey; label: string; short: string; hint: string; color: string; cls: string }[] = [
  { key: "hung_up", label: "Hung up (<10s)", short: "Hung up <10s", hint: "Picked up, gone in under 10 seconds", color: "#9f1239", cls: "bg-rose-50 text-rose-700" },
  { key: "early_drop", label: "Early drop-off (<30s)", short: "Early drop <30s", hint: "Left between 10 and 30 seconds", color: "#d97706", cls: "bg-amber-50 text-amber-700" },
  { key: "no_data", label: "No data (30s+)", short: "No data", hint: "Talked 30s or more, no core detail captured", color: "#a8a29e", cls: "bg-stone-100 text-stone-600" },
  { key: "partial", label: "Partial conversation", short: "Partial", hint: "Some but not all core details captured", color: "#0284c7", cls: "bg-sky-50 text-sky-700" },
  { key: "full", label: "Full conversation", short: "Full", hint: "All required core details captured", color: "#0f766e", cls: "bg-emerald-50 text-emerald-800" },
  { key: "never_connected", label: "Never connected", short: "Never connected", hint: "Busy, failed or no answer", color: "#d6d3d1", cls: "bg-stone-100 text-stone-600" },
  { key: "not_assessed", label: "Not assessed yet", short: "Not assessed", hint: "Talked 30s+ but no captured data to judge yet", color: "#e7e5e4", cls: "bg-stone-100 text-stone-500" },
];
export const BUCKET = Object.fromEntries(BUCKETS.map((b) => [b.key, b])) as Record<BucketKey, (typeof BUCKETS)[number]>;

export type OutcomeAgent = {
  experiment_id: string; agent_name: string | null; name: string | null; target_role: string | null; app_version: number | null;
  status: string | null; started_at: string | null; direction: string | null;
  attempts: number; never_connected: number; hung_up: number; early_drop: number; no_data: number; partial: number; full: number;
  not_assessed: number; successful: number;
};
export type OutcomeConfig = { segment: string; success_min_fields: number; required_fields: string[] };
export type Outcomes = { totals: Record<string, number>; by_agent: OutcomeAgent[]; config: OutcomeConfig[]; generated_at: string };

export const connected = (a: Pick<OutcomeAgent, "attempts" | "never_connected">) => a.attempts - a.never_connected;
export const agentLabel = (a: Pick<OutcomeAgent, "agent_name" | "experiment_id">) => a.agent_name || a.experiment_id;

// Version number from "worker-outbound-agent-v8"; falls back to the Sarvam app version.
export const versionOf = (a: Pick<OutcomeAgent, "agent_name" | "app_version">): number | null => {
  const m = a.agent_name?.match(/-v(\d+)$/);
  return m ? Number(m[1]) : a.app_version ?? null;
};
// Versions are only comparable within the same segment and direction (worker-outbound, worker-inbound, ...).
export const groupOf = (a: Pick<OutcomeAgent, "target_role" | "direction">) => `${a.target_role || "unknown"}-${a.direction || "unknown"}`;

// Agents in each segment-direction group, oldest version first. Untagged and unversioned agents are left out.
export function versionChains(agents: OutcomeAgent[]): Record<string, OutcomeAgent[]> {
  const out: Record<string, OutcomeAgent[]> = {};
  for (const a of agents) {
    if (!a.agent_name || versionOf(a) === null) continue;
    (out[groupOf(a)] ||= []).push(a);
  }
  for (const k of Object.keys(out)) out[k].sort((x, y) => (versionOf(x) ?? 0) - (versionOf(y) ?? 0));
  return out;
}
export function previousVersion(agents: OutcomeAgent[], id: string): OutcomeAgent | null {
  const me = agents.find((a) => a.experiment_id === id);
  if (!me) return null;
  const chain = versionChains(agents)[groupOf(me)] || [];
  const i = chain.findIndex((a) => a.experiment_id === id);
  return i > 0 ? chain[i - 1] : null;
}

// The backend answers "Unsupported action" until the outcomes SQL function and the new dashboard-api are deployed.
export const outcomesError = (msg: string) =>
  /unsupported action|dashboard_outcomes|does not exist/i.test(msg)
    ? "Call outcomes will appear here once the dashboard API and database function are updated."
    : "Call outcomes could not load: " + msg;

export function useOutcomes(experiment: string) {
  const [state, setState] = useState<{ key: string; data?: Outcomes; error?: string } | null>(null);
  useEffect(() => {
    let live = true;
    api({ action: "outcomes", experiment }).then((j) => live && setState({ key: experiment, data: j.outcomes })).catch((e) => live && setState({ key: experiment, error: e.message }));
    return () => { live = false; };
  }, [experiment]);
  const ready = state?.key === experiment;
  return { data: ready ? state?.data ?? null : null, error: ready ? state?.error || "" : "", loading: !ready };
}

// ---- comparing two versions ----
const erf = (x: number) => {
  const s = Math.sign(x), t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
};
const normCdf = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2));

export type Compared = { diff: number; z: number; p: number };
// Two-sided two-proportion z-test: is the success rate of `b` (x2 of n2) different from `a` (x1 of n1)?
export function twoProportion(x1: number, n1: number, x2: number, n2: number): Compared | null {
  if (n1 < 1 || n2 < 1) return null;
  const p1 = x1 / n1, p2 = x2 / n2, p = (x1 + x2) / (n1 + n2), se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
  if (se === 0) return { diff: p2 - p1, z: 0, p: 1 };
  const z = (p2 - p1) / se;
  return { diff: p2 - p1, z, p: 2 * (1 - normCdf(Math.abs(z))) };
}

export const MIN_ATTEMPTS_TO_COMPARE = 100;
export const MIN_CONNECTED_TO_COMPARE = 50;
export type Verdict = { tone: "good" | "bad" | "flat" | "warn"; text: string };
export type Basis = "attempts" | "connected";
const baseOf = (a: OutcomeAgent, basis: Basis) => (basis === "attempts" ? a.attempts : connected(a));

// Plain-words verdict on "did the new version improve?", for successful calls out of all attempts (the headline
// definition) or out of connected calls (takes pick-up rate out of the comparison). Honest about thin or unassessed data.
export function verdict(prev: OutcomeAgent, cur: OutcomeAgent, basis: Basis = "attempts"): Verdict {
  const min = basis === "attempts" ? MIN_ATTEMPTS_TO_COMPARE : MIN_CONNECTED_TO_COMPARE;
  const unit = basis === "attempts" ? "attempts" : "connected calls";
  if (baseOf(prev, basis) < min || baseOf(cur, basis) < min)
    return { tone: "warn", text: `Too few ${unit} to compare (need ${min}+ on each side).` };
  const unassessed = Math.max(prev.not_assessed / Math.max(1, connected(prev)), cur.not_assessed / Math.max(1, connected(cur)));
  if (unassessed > 0.2)
    return { tone: "warn", text: `Many connected calls are not assessed yet (${Math.round(unassessed * 100)}%), so success rates are understated. Backfill first.` };
  const t = twoProportion(prev.successful, baseOf(prev, basis), cur.successful, baseOf(cur, basis));
  if (!t) return { tone: "warn", text: "Not enough data." };
  const pts = (t.diff * 100).toFixed(1);
  if (t.p < 0.05) return t.diff > 0
    ? { tone: "good", text: `Significant improvement: successful calls up ${pts} points (p = ${t.p.toFixed(3)}).` }
    : { tone: "bad", text: `Significantly worse: successful calls down ${Math.abs(Number(pts))} points (p = ${t.p.toFixed(3)}).` };
  return { tone: "flat", text: `No significant change (${Number(pts) >= 0 ? "+" : ""}${pts} points, p = ${t.p.toFixed(2)}). Not yet an improvement.` };
}
