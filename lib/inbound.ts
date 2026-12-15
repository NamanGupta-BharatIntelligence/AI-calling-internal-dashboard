export type InboundTag = { id: string; name: string; people_count?: number };
export type PeopleCallerType = "employer" | "employee" | "ustad";
export type PeopleCallerBucket = PeopleCallerType | "unknown";
export const PEOPLE_CALLER_LABELS: Record<PeopleCallerBucket, string> = { employer: "Employer", employee: "Employee", ustad: "Ustad", unknown: "Unknown" };

export type InboundPerson = {
  profile_id: string;
  name: string | null;
  phone_number: string | null;
  role: string;
  caller_type?: PeopleCallerBucket | null;
  profile_completed?: boolean | null;
  calls: number;
  connected: number;
  callbacks: number;
  talk_seconds: number;
  best_duration: number | null;
  last_call_at: string | null;
  last_call_summary: string | null;
  segment: string;
  last_experiment: string | null;
  tags: InboundTag[];
  has_meta_lead: boolean;
  has_sarvam_call: boolean;
};

export type InboundOverview = {
  totals: { calls: number; connected: number; talk_seconds: number; people: number; repeat_callers: number };
  by_day: { day: string; calls: number; connected: number }[];
  by_hour: { hour: number; calls: number }[];
  leaders: { calls: InboundPerson[]; minutes: InboundPerson[]; longest: InboundPerson[]; recent: InboundPerson[] };
};

export type InboundLeaderboard = {
  data: InboundPerson[];
  pagination: { page: number; limit: number; total_records: number; total_pages: number; has_next_page: boolean };
};

export type InboundList = {
  data: InboundPerson[];
  inbound_callers?: Record<PeopleCallerBucket, number>;
  pagination: { page: number; limit: number; total_records: number; total_pages: number; has_next_page: boolean };
};

export async function inboundApi<T = unknown>(payload: Record<string, unknown>): Promise<T> {
  const r = await fetch("/api/inbound", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.success === false) throw new Error(j.error || `Request failed (${r.status})`);
  return j as T;
}
