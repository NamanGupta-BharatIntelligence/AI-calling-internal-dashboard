export type Direction = "inbound" | "outbound";

export type CallCounts = {
  calls: number;
  people: number;
  connected: number;
  busy: number;
  no_answer: number;
  failed: number;
  prior_form_matches: number;
  linked_form_calls: number;
  campaign_calls: number;
  named_campaign_calls: number;
  calls_with_number: number;
  callbacks: number;
};

export type CampaignGroup = CallCounts & {
  campaign_id: string | null;
  campaign_name: string | null;
  uploaded_contacts: number;
  people_who_called_back: number;
};

export type NumberGroup = { business_number: string | null; label: string | null; calls: number; people: number };

export type CallSummary = {
  totals: CallCounts & { repeat_people: number; people_who_called_back: number };
  campaigns: CampaignGroup[];
  numbers: NumberGroup[];
};

export type CallRow = {
  id: string;
  name: string | null;
  phone_number: string | null;
  at: string;
  duration_sec: number | null;
  connectivity_status: string;
  business_number: string | null;
  campaign_id: string | null;
  campaign_name: string | null;
  campaign_source: "direct" | "callback" | "none";
  meta_lead_id: string | null;
  ad_name: string | null;
  ad_id: string | null;
  has_meta_form: boolean;
};

export type MetaAdGroup = {
  ad_name: string | null;
  ad_ids: string[];
  meta_campaigns: string[];
  forms: number;
  calls: number;
  people: number;
  connected: number;
};

export type MetaLead = {
  id: string;
  ad_name: string | null;
  ad_id: string | null;
  adset_name: string | null;
  adset_id: string | null;
  campaign_name: string | null;
  campaign_id: string | null;
  form_name: string | null;
  form_id: string | null;
  created_time: string | null;
  at?: string;
  platform: string | null;
  is_organic: boolean | null;
  full_name: string | null;
  phone_number: string | null;
  city: string | null;
  answers: Record<string, unknown>;
};

export type CallPage<T> = {
  data: T[];
  pagination: { page: number; limit: number; total_records: number; total_pages: number };
};

export type FormAnswerField = "work_type" | "experience" | "willing_to_send_video" | "city";
export type FormAnswerFilter = { field: FormAnswerField; value: string };

export type FormAnswerSummary = {
  summary_total: number;
  linked_people: number;
  answer_breakdowns: Partial<Record<FormAnswerField, {
    answered: number;
    top: { label: string; submissions: number }[];
  }>>;
};

const dateFormat = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
});

export function timestamp(value?: string | null) {
  if (!value) return "—";
  const time = new Date(value);
  return Number.isNaN(time.getTime()) ? "—" : dateFormat.format(time);
}

export const campaignLabel = (name: string | null, id: string | null) => name || (id ? "Unnamed Sarvam campaign" : "No Sarvam campaign");
export const adLabel = (name: string | null) => name || "Unnamed Meta ad";
export const lineLabel = (number: string | null) => number || "Unknown number";
