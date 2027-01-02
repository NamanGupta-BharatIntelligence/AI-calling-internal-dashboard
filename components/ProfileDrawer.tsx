"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { blank, date, dateTime, dur, fmt, hoursLabel, nf, pretty } from "@/lib/format";
import { SEGMENTS } from "@/lib/segments";
import { BUCKET } from "@/lib/outcomes";
import type { InboundTag } from "@/lib/inbound";
import MetaLeadForms from "@/components/MetaLeadForms";
import ProfileAttribute from "@/components/ProfileAttribute";
import ProfileCompletionBadge from "@/components/ProfileCompletionBadge";
import ProfileMatching from "@/components/ProfileMatching";
import WorkCards from "@/components/WorkCards";
import WhatsAppTemplateSend from "@/components/WhatsAppTemplateSend";

/* eslint-disable @typescript-eslint/no-explicit-any */
const WORKER_GROUPS: [string, string[]][] = [
  ["Basic information", ["age_band", "gender", "home_village_district", "living_while_working", "work_mode", "skills", "years_paid_work"]],
  ["Last paid work", ["last_paid_when", "sector", "task_and_place", "how_found", "hired_by", "pay_basis", "amount_agreed_inr", "piece_quantity_unit", "hours_worked", "amount_received_inr", "paid_when", "contractor_cut_inr", "other_deductions_inr", "total_deductions_inr", "travel_mode", "travel_time_min", "fare_roundtrip_inr"]],
  ["Factory work", ["factory_role", "factory_employed_through", "factory_monthly_take_home_inr", "factory_agency_commission_inr", "factory_pf_esi", "factory_shift", "factory_hours_per_shift", "factory_working_days_month", "factory_overtime_per_hour_inr", "factory_months_in_job"]],
  ["Availability & preferences", ["days_worked_last_7", "days_looked_no_work_last_7", "employers_last_30d", "work_kinds_last_30d", "highest_known_day_rate_inr", "highest_rate_work_and_place", "barriers_to_better_work", "would_switch_for_100_more", "lowest_day_rate_accepted_inr", "max_travel_min_each_way", "willing_to_relocate", "advance_or_loan_taken"]],
];
const CONTRACTOR_KEYS = ["company_or_agency_name", "organization_name", "sectors_active", "total_workers_managed", "total_workers", "base_location", "primary_location", "work_types"];
const PROFILE_BASICS = [
  ["Gender", ["gender"]],
  ["Age", ["age", "age_band"]],
  ["Location", ["home_village", "home_village_district", "city", "location", "base_location", "primary_location"]],
  ["Work", ["work_wanted", "work_type", "work_types", "sector", "sectors_active"]],
  ["Skills", ["skills", "skills_list"]],
  ["Experience", ["years_paid_work", "experience"]],
  ["Work mode", ["work_mode"]],
  ["Availability", ["availability_date", "available_from", "availability", "start_date_or_urgency"]],
] as const;
const CALL_PAGE_SIZE = 20;

function isBasicValue(value: unknown): boolean {
  if (typeof value === "string") {
    const cleaned = value.trim();
    return cleaned !== "" && !cleaned.startsWith("{") && !cleaned.startsWith("[");
  }
  if (Array.isArray(value)) return value.length > 0 && value.every((item) => typeof item === "string" && isBasicValue(item));
  return typeof value === "number" && Number.isFinite(value);
}

function Section({ title, fields, hideEmpty }: { title: string; fields: [string, unknown][]; hideEmpty?: boolean }) {
  const cells = fields.filter(([, v]) => !blank(v));
  if (hideEmpty && !cells.length) return null;
  return (
    <section><h3 className="font-bold text-sm mb-3">{title}</h3>
      <div className="detail-row">
        {cells.length ? cells.map(([k, v]) => (
          <div key={k} className="detail-cell"><div className="label">{pretty(k)}</div><div className="text-sm font-semibold text-stone-800 mt-1 break-words">{fmt(v)}</div></div>
        )) : <p className="text-sm muted col-span-full">Nothing recorded yet.</p>}
      </div>
    </section>
  );
}

function transcriptText(l: any) {
  const t = l.transcript;
  if (Array.isArray(t) && t.length) return t.filter(Boolean).map((m: any) => {
    const speaker = ["agent", "assistant"].includes(m.role) ? "Agent" : ["user", "caller"].includes(m.role) ? "Caller" : "Other";
    const original = m.indic_text || m.text;
    const lines = [...new Set([original, m.en_text].filter(Boolean))];
    return `${speaker}: ${lines.join("\n")}`;
  }).join("\n\n");
  const v = l.transcript_snippet;
  if (blank(v)) return "No transcript saved for this call";
  if (typeof v === "string") { try { const x = JSON.parse(v); return x.transcript || JSON.stringify(x); } catch { return v; } }
  return v.transcript || JSON.stringify(v);
}

function Recording({ id, profile }: { id: string; profile: string }) {
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [src, setSrc] = useState("");
  const [err, setErr] = useState("");
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audio = useRef<HTMLAudioElement>(null);


  async function load() {
    setState("loading"); setErr(""); setSrc("");
    try {
      const r = await fetch(`/api/recording?call=${encodeURIComponent(id)}&profile=${encodeURIComponent(profile)}`, { method: "POST" });
      if (!r.ok) {
        const j = await r.json().catch(() => null);
        throw new Error(j?.error || `Recording could not be loaded (${r.status})`);
      }
      setSrc((await r.json()).url);
      setState("ready");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Recording could not be loaded");
      setState("error");
    }
  }

  const togglePlayback = async () => {
    const player = audio.current;
    if (!player) return;
    if (!player.paused) { player.pause(); return; }
    try { await player.play(); }
    catch { setErr("Playback failed. Reload the recording to retry."); setState("error"); }
  };

  if (state === "idle") return <button className="btn btn-primary min-h-12 px-5 text-sm" onClick={load}><span aria-hidden="true" className="mr-2 text-base">▶</span>Play recording</button>;
  if (state === "loading") return <span className="inline-flex min-h-12 items-center gap-2 text-sm muted" role="status"><span className="animate-spin rounded-full border-2 border-stone-300 border-t-teal-700 w-4 h-4" />Loading recording…</span>;
  if (state === "error") return <div><p className="text-sm text-rose-700">{err}</p><button className="btn btn-ghost min-h-11 mt-2" onClick={load}>Try again</button></div>;
  return <div className="space-y-2"><div className="flex items-center gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3 sm:p-4">
    <audio ref={audio} onError={() => { setErr("Recording unavailable or playback expired."); setState("error"); }} autoPlay src={src} className="hidden" onPlay={event => {
      document.querySelectorAll<HTMLAudioElement>("audio[data-profile-call]").forEach(other => {
        if (other !== event.currentTarget) other.pause();
      });
      setPlaying(true);
    }} data-profile-call={id} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)} onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)} />
    <button type="button" onClick={() => { void togglePlayback(); }} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-teal-800 text-white shadow-sm hover:bg-teal-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700" aria-label={playing ? "Pause recording" : "Play recording"}>
      {playing ? <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM15 5h4v14h-4z" /></svg> : <svg viewBox="0 0 24 24" className="h-5 w-5 translate-x-px" fill="currentColor" aria-hidden="true"><path d="M7 4.8c0-.8.9-1.3 1.6-.9l11 6.7a1.6 1.6 0 0 1 0 2.8l-11 6.7c-.7.4-1.6-.1-1.6-.9V4.8Z" /></svg>}
    </button>
    <div className="min-w-0 flex-1">
      <input type="range" min={0} max={duration || 0} step={0.1} value={Math.min(currentTime, duration || 0)} onChange={(e) => { const time = Number(e.target.value); if (audio.current) audio.current.currentTime = time; setCurrentTime(time); }} disabled={!duration} className="w-full accent-teal-800" aria-label="Recording position" />
      <div className="flex justify-between text-[11px] muted tnum"><span>{dur(currentTime)}</span><span>{dur(duration)}</span></div>
    </div>
  </div></div>;
}

export function CallCard({ l }: { l: any }) {
  const c = l.connectivity_status || (["busy", "failed", "no_answer"].includes(l.call_status) ? l.call_status : "connected");
  const chip = c === "connected" ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700";
  const ender = l.end_reason === "USER_ENDS" ? "Caller hung up" : l.end_reason === "AGENT_ENDS" ? "Agent ended" : l.end_reason;
  const bits = [l.direction, l.language_used && "Language: " + l.language_used, l.experiment_id && "Experiment: " + l.experiment_id, l.app_version && "Agent v" + l.app_version, l.num_messages != null && l.num_messages + " messages", l.data_quality && "Quality: " + l.data_quality].filter(Boolean);
  const oc = l.outcome, bucket = oc ? BUCKET[oc.bucket as keyof typeof BUCKET] : null;
  const cb = l.callback_of;   // set on an inbound call that answers an earlier outbound attempt
  const cbText = cb ? ["Earlier outbound call on " + dateTime(cb.attempted_at), cb.experiment_id, cb.result && pretty(cb.result), cb.hours_before != null && hoursLabel(cb.hours_before) + " later"].filter(Boolean).join(" · ") : "";
  return (
    <article className="border border-stone-200 rounded-lg p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`chip ${chip}`}>{pretty(c)}</span>
          {cb && <span className="chip bg-sky-50 text-sky-700" title="This person was called earlier and is calling back">Callback</span>}
          {l.callbacks_received > 0 && <span className="chip bg-sky-50 text-sky-700" title="Inbound calls that answer this call">Called back ×{nf(l.callbacks_received)}</span>}
          {bucket && <span className={`chip ${bucket.cls}`} title={bucket.hint}>{bucket.label}</span>}
          {oc?.is_successful === true && <span className="chip bg-emerald-50 text-emerald-800">Successful call</span>}
          {l.call_status && l.call_status !== c && <span className="chip bg-stone-100 text-stone-600">{pretty(l.call_status)}</span>}
          {l.duration_sec != null && <span className="text-xs font-semibold">{dur(l.duration_sec)}</span>}
          {ender && <span className="text-[11px] muted">· {ender}</span>}
        </div>
        <div className="text-[11px] muted">{dateTime(l.attempted_at || l.created_at)}</div>
      </div>
      <div className="text-[11px] text-stone-500 mt-2">{bits.join(" · ")}</div>
      {cb && <div className="text-[11px] text-sky-700 mt-1">{cbText}</div>}
      {oc?.core_fields_total != null && <div className="text-[11px] text-stone-500 mt-1">Core details captured: {oc.core_fields_captured ?? "—"} of {oc.core_fields_total}{oc.captured_fields?.length ? ` (${oc.captured_fields.map((f: string) => pretty(f)).join(", ")})` : ""}</div>}

      {l.call_summary && <p className="text-sm text-stone-800 mt-3">{l.call_summary}</p>}
      {l.caller_classification && <section className="mt-3 rounded-lg border border-teal-100 bg-teal-50 p-3 text-sm text-teal-950">
        <div className="label">AI assessment for this call</div>
        <p className="mt-1 font-semibold">
          {new Map([["employee", "Worker"], ["employer", "Employer"], ["ustad", "Ustad"], ["both", "Hiring and seeking work · review needed"]]).get(l.caller_classification.role) || "Unclear"}
          {l.caller_classification.confidence && ` · ${l.caller_classification.confidence} confidence`}
        </p>
        {l.caller_classification.evidence && <blockquote className="mt-2 break-words">
          {l.caller_classification.source === "summary" ? "Call summary" : "Caller"} — “{l.caller_classification.evidence}”
        </blockquote>}
      </section>}
      {(c === "connected" || l.recording_available) && <div className="mt-3">{l.recording_available && l.profile_id
        ? <Recording id={l.id} profile={l.profile_id} />
        : <span className="text-xs muted">{l.recording_status === "review" ? "Profile match needs review" : l.interaction_id && ["pending", "processing"].includes(l.recording_status) ? "Recording processing" : "Recording unavailable for this call"}</span>}</div>}
      {c === "connected" && <details className="mt-3"><summary className="btn btn-primary min-h-12 px-5 text-sm list-none cursor-pointer inline-flex items-center [&::-webkit-details-marker]:hidden"><svg viewBox="0 0 24 24" className="w-4 h-4 mr-2" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M7 3.75h7l4 4V20a.25.25 0 0 1-.25.25h-10.5A.25.25 0 0 1 7 20V4a.25.25 0 0 1 .25-.25Z"/><path d="M14 4v4h4M10 12h5M10 15h5M10 18h3" strokeLinecap="round" strokeLinejoin="round"/></svg>Transcript</summary><p className="text-sm text-stone-700 mt-3 whitespace-pre-wrap break-words">{transcriptText(l)}</p></details>}
      {l.interviewer_notes && <p className="text-xs text-stone-500 mt-3">Notes: {l.interviewer_notes}</p>}
    </article>
  );
}

function TagEditor({ profileId, tags, request, onChange }: { profileId: string; tags: InboundTag[]; request: typeof api; onChange: (tags: InboundTag[]) => void }) {
  const [catalog, setCatalog] = useState<InboundTag[]>([]);
  const [name, setName] = useState("");
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    request({ action: "tags" }).then((j) => { if (active) setCatalog(j.tags || []); })
      .catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [request]);

  const add = async (tagId: string) => {
    setBusy(true); setError("");
    try {
      const result = await request({ action: "add_tag", profile_id: profileId, tag_id: tagId });
      onChange(result.tags || []);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not add tag"); }
    setChoice("");
    setBusy(false);
  };
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true); setError("");
    try {
      const result = await request({ action: "create_tag", name: name.trim() });
      const tag = result.tag as InboundTag;
      setCatalog((current) => current.some((t) => t.id === tag.id) ? current : [...current, tag].sort((a, b) => a.name.localeCompare(b.name)));
      const updated = await request({ action: "add_tag", profile_id: profileId, tag_id: tag.id });
      onChange(updated.tags || []); setName("");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create tag"); }
    setBusy(false);
  };
  const remove = async (tagId: string) => {
    setBusy(true); setError("");
    try {
      const result = await request({ action: "remove_tag", profile_id: profileId, tag_id: tagId });
      onChange(result.tags || []);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not remove tag"); }
    setBusy(false);
  };
  const available = catalog.filter((tag) => !tags.some((assigned) => assigned.id === tag.id));

  return <section className="rounded-lg border border-stone-200 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-sm">Tags</h3><span className="text-xs muted">Organize this person for the dashboard</span></div>
    <div className="flex flex-wrap gap-2 mt-3">{tags.length ? tags.map((tag) => <span key={tag.id} className="inline-flex items-center gap-1.5 rounded-md bg-teal-50 px-2 py-1 text-xs font-medium text-teal-800">{tag.name}<button type="button" disabled={busy} onClick={() => remove(tag.id)} className="text-teal-600 hover:text-rose-700 disabled:opacity-50" aria-label={`Remove ${tag.name} tag`}>×</button></span>) : <p className="text-xs muted">No tags yet.</p>}</div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
      <label><span className="label block mb-1">Add an existing tag</span><select className="field w-full min-w-0" disabled={busy || !available.length} value={choice} onChange={(e) => { const id = e.target.value; setChoice(id); if (id) void add(id); }}><option value="">{available.length ? "Choose a tag" : "No other tags"}</option>{available.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}</select></label>
      <form onSubmit={create}><label className="label block mb-1" htmlFor={`new-tag-${profileId}`}>Create and attach a tag</label><div className="flex gap-2"><input id={`new-tag-${profileId}`} className="field min-w-0 flex-1" disabled={busy} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Follow up" /><button className="btn btn-primary" disabled={busy || !name.trim()}>Add</button></div></form>
    </div>
    {error && <p className="text-xs text-rose-700 mt-2" role="alert">{error}</p>}
  </section>;
}

// Unmounted entirely when closed; keyed by id so each profile starts from a clean state.
export default function ProfileDrawer({ id, onClose, request = api, historyFilters = false, tagsEnabled = false, matchingEnabled = false, compactDetails = false, onProfileChange }: { id: string | null; onClose: () => void; request?: typeof api; historyFilters?: boolean; tagsEnabled?: boolean; matchingEnabled?: boolean; compactDetails?: boolean; onProfileChange?: () => void }) {
  return id ? <DrawerBody key={id} id={id} onClose={onClose} request={request} historyFilters={historyFilters} tagsEnabled={tagsEnabled} matchingEnabled={matchingEnabled} compactDetails={compactDetails} onProfileChange={onProfileChange} /> : null;
}

function DrawerBody({ id, onClose, request, historyFilters, tagsEnabled, matchingEnabled, compactDetails, onProfileChange }: { id: string; onClose: () => void; request: typeof api; historyFilters: boolean; tagsEnabled: boolean; matchingEnabled: boolean; compactDetails: boolean; onProfileChange?: () => void }) {
  const [state, setState] = useState<{ profile?: any; calls: any[]; total: number; hasNext: boolean; page: number; error?: string; loading: boolean }>({ calls: [], total: 0, hasNext: false, page: 1, loading: true });
  const [audioOnly, setAudioOnly] = useState(false);
  const recordingsOnly = historyFilters && audioOnly;
  const [direction, setDirection] = useState("all");
  const [refresh, setRefresh] = useState(0);
  const [historyBusy, setHistoryBusy] = useState(false);
  const linkedCalls = state.calls.filter(call => call.profile_id === id && (direction === "all" || call.direction === direction));
  const playable = linkedCalls.filter(call => call.recording_available === true);
  const visibleCalls = audioOnly ? playable : linkedCalls;
  const [moreBusy, setMoreBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportError, setExportError] = useState("");
  const [recordingErrors, setRecordingErrors] = useState(0);
  const [showWhatsApp, setShowWhatsApp] = useState(false);

  const downloadProfile = async () => {
    setExportBusy(true);
    setExportError("");
    setRecordingErrors(0);
    try {
      const response = await fetch(`/api/profile-export?profile=${encodeURIComponent(id)}`);
      if (!response.ok || response.headers.get("Content-Type") !== "application/zip") {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || "Could not download the profile ZIP. Please try again.");
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `profile-${id}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setRecordingErrors(Number(response.headers.get("X-Profile-Recording-Errors")));
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Could not download the profile ZIP.");
    } finally {
      setExportBusy(false);
    }
  };

  useEffect(() => {
    let active = true;
    const history = historyFilters ? { direction, recordings_only: recordingsOnly } : undefined;
    request({ action: "detail", profile_id: id, history, call_pagination: { page: 1, limit: CALL_PAGE_SIZE } })
      .then((j) => {
        if (!active) return;
        if (historyFilters && !j.call_pagination.history_filters) throw new Error("Call directions require the updated dashboard API.");
        setState(s => ({ profile: s.profile ?? j.profile, calls: j.call_logs || [], total: j.call_pagination.total_records, hasNext: j.call_pagination.has_next_page, page: 1, loading: false }));
      })
      .catch((e) => { if (active) setState(s => ({ ...s, calls: [], total: 0, hasNext: false, page: 1, loading: false, error: e.message })); })
      .finally(() => { if (active) setHistoryBusy(false); });
    return () => { active = false; };
  }, [id, request, historyFilters, direction, recordingsOnly, refresh]);

  function filterHistory(next: string, recordings: boolean) {
    if (historyBusy || moreBusy) return;
    if (!historyFilters && recordings !== audioOnly) {
      setAudioOnly(recordings);
      return;
    }
    setHistoryBusy(true);
    setDirection(next);
    setAudioOnly(recordings);
    setRefresh(value => value + 1);
  }

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [onClose]);

  const loadMoreCalls = async () => {
    if (moreBusy || !state.hasNext) return;
    setMoreBusy(true);
    try {
      const page = state.page + 1;
      const m = await request({ action: "detail", profile_id: id, history: historyFilters ? { direction, recordings_only: recordingsOnly } : undefined, call_pagination: { page, limit: CALL_PAGE_SIZE } });
      setState((s) => ({ ...s, error: undefined, calls: [...s.calls, ...(m.call_logs || [])], total: m.call_pagination.total_records, hasNext: m.call_pagination.has_next_page, page }));
    } catch (e: any) { setState((s) => ({ ...s, error: e.message })); }
    setMoreBusy(false);
  };

  const p = state.profile, cs = p?.call_summary || {}, seg = SEGMENTS[cs.segment] || SEGMENTS.not_called;
  const meta = p?.attributes_meta || {};
  const known = Object.entries(p?.attributes || {}).filter(([key]) => key !== "profile_completed" || p?.profile_completed === undefined);
  const forms = Array.isArray(p?.meta_forms) ? p.meta_forms : null;
  const specific = p?.specific_details;
  const basicFields = compactDetails ? PROFILE_BASICS.map(([label, keys]): [string, unknown] => [
    label, [p?.attributes, specific, p?.source_attributes]
      .flatMap((record) => keys.map((key) => record?.[key]))
      .find(isBasicValue),
  ]) : [];
  const formDetails = forms && <section><h3 className="mb-3 text-sm font-bold">Meta submissions by ad</h3><MetaLeadForms forms={forms} /></section>;
  const surveyGroups = p?.role === "contractor" ? [["Contractor information", CONTRACTOR_KEYS]] as const : WORKER_GROUPS;
  const surveyDetails = specific ? surveyGroups.map(([title, keys]) => ({ title, fields: keys.map((key): [string, unknown] => [key, specific[key]]) })) : [];
  const hasMoreDetails = Boolean(forms?.length || known.length || surveyDetails.some(({ fields }) => fields.some(([, value]) => !blank(value))));
  const profileDetails = <>
    {known.length > 0 && <section><h3 className="mb-3 text-sm font-bold">What we know</h3><div className="detail-row">{known.map(([key, value]) => (
      <ProfileAttribute key={key} name={key} value={value} source={meta[key]} />))}</div></section>}
    {surveyDetails.map(({ title, fields }) => <Section key={title} title={`${title} (older survey)`} fields={fields} hideEmpty={compactDetails || p.role !== "contractor"} />)}
  </>;

  return (
    <>
      <div className="fixed inset-0 bg-stone-950/30 z-30" onClick={onClose} />
      <aside className={`fixed z-40 top-0 right-0 h-full w-full max-w-3xl bg-white shadow-2xl overflow-y-auto drawer-in`}>
        <div className="sticky top-0 bg-white/95 backdrop-blur border-b border-stone-200 p-5 flex flex-wrap gap-3 justify-between items-start z-10">
          <div><p className="label">Profile</p><h2 className="text-xl font-semibold mt-1">{p ? p.name || "Name not provided" : "Profile"}</h2>
            <p className="text-xs muted mt-1">{p ? `${p.phone_number || "No phone"} · Added ${date(p.created_at)}` : ""}</p>
            {p?.profile_completed !== undefined && <div className="mt-2 flex items-center gap-2"><span className="label">Profile completion</span><ProfileCompletionBadge value={p.profile_completed} /></div>}
          </div>
          <div className="flex flex-wrap gap-2">
            {p && <button type="button" className="btn btn-ghost" disabled={exportBusy} onClick={() => { void downloadProfile(); }}>
              {exportBusy ? "Preparing ZIP…" : "Download ZIP"}
            </button>}
            {p && matchingEnabled && <button type="button" className="btn btn-primary" onClick={() => setShowWhatsApp(true)}>Send on WhatsApp</button>}
            <button className="btn btn-ghost" onClick={onClose} aria-label="Close">Close</button>
          </div>
        </div>
        <div className="p-5 space-y-6">
          {state.loading && <p className="text-sm muted">Loading profile and call history…</p>}
          {state.error && <p className="text-sm text-rose-600">{state.error}</p>}
          {exportError && <p role="alert" className="text-sm text-rose-600">{exportError}</p>}
          {recordingErrors > 0 && <p role="status" className="text-sm text-amber-800">
            Audio retrieval failed for {recordingErrors} {recordingErrors === 1 ? "call" : "calls"}. See recordings.json in the ZIP.
          </p>}
          {p && (<>
            <section className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <div className="detail-cell"><div className="label">Best call so far</div><div className="mt-2"><span className={`chip ${seg.cls}`}>{seg.label}</span></div></div>
              <div className="detail-cell"><div className="label">Inbound calls</div><div className="text-sm font-semibold mt-1">{nf(cs.connected)} connected / {nf(cs.calls)}</div></div>
              <div className="detail-cell"><div className="label">Callbacks</div><div className="text-sm font-semibold mt-1">{nf(cs.callbacks)}</div></div>
              <div className="detail-cell"><div className="label">Best inbound call</div><div className="text-sm font-semibold mt-1">{dur(cs.best_duration)}</div></div>
              <div className="detail-cell"><div className="label">Consent to contact</div><div className="text-sm font-semibold mt-1">{p.consent_to_contact || "—"}</div></div>
            </section>
            {(matchingEnabled || compactDetails) && <WorkCards key={id} profileId={id}/>}
            {matchingEnabled && <ProfileMatching profileId={id} profile={p} request={request} onChange={onProfileChange} />}
            {tagsEnabled && <TagEditor profileId={id} tags={p.tags || []} request={request} onChange={(tags) => {
              setState((s) => ({ ...s, profile: { ...s.profile, tags } }));
              onProfileChange?.();
            }} />}
            {!compactDetails && formDetails}
            {p.last_call_summary && <section className="rounded-lg bg-teal-50 border border-teal-100 p-4"><div className="label text-teal-700">Latest call summary</div><p className="text-sm text-teal-950 mt-2 leading-relaxed">{p.last_call_summary}</p></section>}
            {compactDetails && <Section title="Basic information" fields={basicFields} hideEmpty />}
            {compactDetails ? hasMoreDetails && <details className="group rounded-lg border border-stone-200">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-4 text-sm font-semibold hover:bg-stone-50 [&::-webkit-details-marker]:hidden">
                More profile details <span className="text-xs muted group-open:rotate-180" aria-hidden="true">▾</span>
              </summary>
              <div className="space-y-5 border-t border-stone-200 p-4">
                {forms && forms.length > 0 && formDetails}
                {profileDetails}
              </div>
            </details> : profileDetails}
            <section>
              <div className="flex items-center justify-between mb-3"><h3 className="font-bold text-sm">Call history</h3><span className="text-xs muted">{historyBusy ? "Loading..." : <>{nf(state.total)} {historyFilters && audioOnly ? "recordings" : "calls"}</>}</span></div>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {historyFilters && <select className="field min-h-11" aria-label="Call direction" value={direction} disabled={historyBusy || moreBusy} onChange={e => filterHistory(e.target.value, audioOnly)}>
                  <option value="all">Both directions</option>
                  <option value="inbound">Inbound · They called us</option>
                  <option value="outbound">Outbound · We called them</option>
                </select>}
                {[false, true].map(only => <button key={String(only)} type="button" className={audioOnly === only ? "btn btn-primary min-h-11" : "btn btn-ghost min-h-11"}
                  disabled={historyBusy || moreBusy} aria-pressed={audioOnly === only} onClick={() => { if (only !== audioOnly) filterHistory(direction, only); }}>
                  {only ? "Recordings" : "All calls"}
                </button>)}
                <button type="button" className="btn btn-ghost min-h-11 ml-auto" disabled={historyBusy || moreBusy} onClick={() => filterHistory(direction, audioOnly)}>Refresh recordings</button>
              </div>
              <div className="space-y-3">{historyBusy ? null : visibleCalls.length ? visibleCalls.map(l => <CallCard key={l.id} l={l} />) : <p className="text-sm muted">{audioOnly ? (historyFilters ? "No recordings available for this selection." : "No recordings among the loaded calls.") : "No calls for this selection."}</p>}</div>
              {!historyBusy && state.hasNext && <button className="btn btn-ghost mt-4 w-full min-h-11" disabled={moreBusy} onClick={() => { void loadMoreCalls(); }}>{moreBusy ? "Loading calls…" : `Load ${Math.min(CALL_PAGE_SIZE, state.total - state.calls.length)} more calls · ${nf(state.total - state.calls.length)} remaining`}</button>}
            </section>
          </>)}
        </div>
      </aside>
      {showWhatsApp && p && <WhatsAppTemplateSend profileId={id} profileName={p.name || "Name not provided"}
        onClose={() => setShowWhatsApp(false)} />}
    </>
  );
}
