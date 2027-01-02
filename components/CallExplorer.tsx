"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ChartConfiguration } from "chart.js";
import CallerTypeSelect, { type CallerType } from "@/components/CallerTypeSelect";
import ChartCanvas from "@/components/ChartCanvas";
import DateRangeFilter, { type DateRange } from "@/components/DateRangeFilter";
import FilterStatus, { dateFilterLabel, submitFiltersOnEnter, useAutoApplyFilters } from "@/components/FilterStatus";
import GenderSelect, { type Gender } from "@/components/GenderSelect";
import MetaLeadForms, { MetaFormSummary } from "@/components/MetaLeadForms";
import Pagination from "@/components/Pagination";
import { CallCard } from "@/components/ProfileDrawer";
import {
  adLabel, campaignLabel, lineLabel, timestamp, type CallPage, type CallRow, type CallSummary, type Direction,
  type FormAnswerFilter, type FormAnswerSummary, type MetaAdGroup, type MetaLead,
} from "@/lib/callInsights";
import { dur, nf, pct, pretty } from "@/lib/format";
import { inboundApi } from "@/lib/inbound";

type ResultsView = "calls" | "ads" | "forms";
type View = ResultsView | "trends";
type Selection = { mode: "all" | "unknown" | "exact"; value: string };
type AdSelection = { mode: "all" | "unnamed" | "unmatched" | "exact"; value: string };
type Filters = DateRange & { search: string; status: string; callerType: CallerType; gender: Gender; number: Selection; campaign: Selection; ad: AdSelection; answer: FormAnswerFilter | null };

const ALL = { mode: "all", value: "" } as const;
const RESULT_COLORS: Record<string, string> = {
  connected: "bg-emerald-50 text-emerald-800",
  busy: "bg-amber-50 text-amber-900",
  no_answer: "bg-stone-100 text-stone-700",
  failed: "bg-rose-50 text-rose-800",
};
const TREND_OUTCOMES = [
  { key: "connected", label: "Connected", color: "#0f766e" },
  { key: "no_answer", label: "No answer", color: "#94a3b8" },
  { key: "busy", label: "Busy", color: "#f59e0b" },
  { key: "failed", label: "Failed", color: "#be123c" },
  { key: "other", label: "Other", color: "#a8a29e" },
] as const;
type TrendPeriod = { period: string; calls: number } & Record<(typeof TREND_OUTCOMES)[number]["key"], number>;
export type TrendReport = { undated: number; cadence: "day" | "week" | "month"; periods: TrendPeriod[] };
const TREND_LABELS = { day: "Daily", week: "Weekly", month: "Monthly" };
const SHORT_DATE = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });
const FULL_DATE = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const MONTH_DATE = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", month: "short", year: "numeric" });
const INITIAL: Filters = { start: "", end: "", search: "", status: "", callerType: "", gender: "", number: ALL, campaign: ALL, ad: ALL, answer: null };
const encode = (value: Selection | AdSelection) => value.mode === "exact" ? `exact:${value.value}` : value.mode;
const decode = (value: string): Selection => value.startsWith("exact:") ? { mode: "exact", value: value.slice(6) }
  : value === "unknown" ? { mode: "unknown", value: "" } : ALL;
const selectValue = (value: string | null): Selection => value === null ? { mode: "unknown", value: "" } : { mode: "exact", value };
const errorText = (error: unknown) => error instanceof Error ? error.message : "Could not load call insights";

function payload(direction: Direction, filters: Filters) {
  return {
    direction,
    filters: {
      start: filters.start, end: filters.end, search: filters.search, status: filters.status, caller_type: filters.callerType, gender: filters.gender,
      line_mode: filters.number.mode, number: filters.number.value,
      campaign_mode: filters.campaign.mode, campaign_id: filters.campaign.value,
      ad_mode: filters.ad.mode, ad_name: filters.ad.value,
    },
  };
}

export default function CallExplorer({ direction }: { direction: Direction }) {
  const [draft, setDraft] = useState(INITIAL);
  const [filters, setFilters] = useState(INITIAL);
  const [view, setView] = useState<View>("calls");
  const [viewOnApply, setViewOnApply] = useState<"calls" | "forms" | null>(null);
  const [summary, setSummary] = useState<{ data: CallSummary & Partial<TrendReport>; filters: Filters } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState("");
  const [dateError, setDateError] = useState("");
  const [selectedCall, setSelectedCall] = useState<string | null>(null);
  const inbound = direction === "inbound";
  const showingForms = view === "forms";
  const report = summary?.data;
  const includeTrends = view === "trends";
  const totalsUpdating = !showingForms && summary?.filters !== filters && !error;
  const formFilters = useMemo(() => filters.ad.mode === "unmatched" ? { ...filters, ad: ALL } : filters, [filters]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") setRefresh((value) => value + 1);
    }, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (showingForms) return;
    let active = true;
    inboundApi<CallSummary>({ action: "calls_summary", include_trends: includeTrends, ...payload(direction, filters) })
      .then((data) => { if (active) { if (includeTrends && !("periods" in data)) throw new Error("Trend metrics require the updated dashboard API."); setSummary({ data, filters }); setError(""); } })
      .catch((error) => { if (active) setError(errorText(error)); });
    return () => { active = false; };
  }, [direction, filters, refresh, showingForms, includeTrends]);

  const updateDraft = (update: Partial<Filters>) => setDraft((current) => ({ ...current, ...update }));

  const chooseAd = (ad: string | null, target: "calls" | "forms") => {
    updateDraft({ ad: ad === null ? { mode: "unnamed", value: "" } : { mode: "exact", value: ad }, answer: null });
    setViewOnApply(target);
  };

  const openView = (next: View) => {
    setViewOnApply(null);
    setView(next);
  };

  const chooseDatePreset = (dates: DateRange) => {
    updateDraft(dates);
    setDateError("");
  };

  const changeDate = (field: "start" | "end", value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setDateError("");
  };

  const totals = summary?.filters === filters ? report?.totals : undefined;
  const metrics = totals ? [
    [inbound ? "Inbound calls" : "Outbound attempts", nf(totals.calls), `${nf(totals.people)} people`],
    ["Connected", nf(totals.connected), `${pct(totals.connected, totals.calls)}% of calls`],
    inbound ? ["Repeat callers", nf(totals.repeat_people), `${nf(totals.callbacks)} callbacks`]
      : ["People who called back", nf(totals.people_who_called_back), `${nf(totals.no_answer)} no answer · ${nf(totals.busy)} busy · ${nf(totals.failed)} failed`],
    ["Calls with a prior Meta form", nf(totals.prior_form_matches), `${nf(totals.linked_form_calls)} calls from people with any linked form`],
  ] : [];
  const activeCampaign = report?.campaigns.find((item) => item.campaign_id === filters.campaign.value);
  const filterKey = (value: Filters) => JSON.stringify({ ...value, search: value.search.trim() });
  const pending = (viewOnApply !== null && viewOnApply !== view) || filterKey(draft) !== filterKey(filters);
  const filterForm = useAutoApplyFilters(draft, pending, draft.search.trim() !== filters.search ? 300 : 0);
  const hasFilters = pending || filterKey(filters) !== filterKey(INITIAL);
  const applied = showingForms ? formFilters : filters;
  const appliedLabels = [
    dateFilterLabel(applied),
    applied.search && `Search · ${applied.search}`,
    applied.gender && `Gender · ${pretty(applied.gender)}`,
    !showingForms && applied.callerType && `Caller type · ${pretty(applied.callerType)}`,
    !showingForms && applied.number.mode !== "all" && `Business number · ${lineLabel(applied.number.value || null)}`,
    !showingForms && applied.campaign.mode !== "all" && `Campaign · ${campaignLabel(activeCampaign?.campaign_name ?? null, applied.campaign.value || null)}`,
    !showingForms && applied.status && `Result · ${pretty(applied.status)}`,
    applied.ad.mode !== "all" && (applied.ad.mode === "unmatched" ? "Calls without a prior Meta form" : `Meta ad · ${adLabel(applied.ad.value || null)}`),
    showingForms && applied.answer && `${pretty(applied.answer.field)} · ${applied.answer.value}`,
  ].filter((label): label is string => Boolean(label));
  const stagedLabels = [
    encode(draft.ad) !== encode(filters.ad) && (draft.ad.mode === "all" ? "Clear Meta ad" :
      draft.ad.mode === "unmatched" ? "Calls without a prior Meta form" : `Meta ad · ${adLabel(draft.ad.value || null)}`),
    showingForms && draft.answer !== applied.answer && (draft.answer ? `${pretty(draft.answer.field)} · ${draft.answer.value}` : "Clear form answer"),
  ].filter((label): label is string => Boolean(label));

  return <div className="space-y-5">
    <section className="panel p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{showingForms ? "Meta form responses" : view === "ads" ? "Meta ads" : view === "trends" ? "Outbound trends" : inbound ? "Inbound calls" : "Outbound calls"}</h1>
        <button type="button" className="btn btn-ghost" onClick={() => setRefresh((value) => value + 1)}>Refresh</button>
      </div>
      <div role="group" aria-label="Insights data" className="mt-4 flex flex-wrap items-center gap-1 rounded-lg bg-stone-100 p-1 w-fit">
        <button type="button" className={view === "calls" ? "btn btn-primary" : "btn hover:bg-white"} aria-pressed={view === "calls"} onClick={() => openView("calls")}>
          {filters.ad.mode === "exact" || filters.ad.mode === "unnamed" ? "Matched calls" : "Calls"}
        </button>
        {!inbound && <button type="button" className={view === "trends" ? "btn btn-primary" : "btn hover:bg-white"} aria-pressed={view === "trends"} onClick={() => openView("trends")}>Trends</button>}
        <button type="button" className={view === "ads" ? "btn btn-primary" : "btn hover:bg-white"} aria-pressed={view === "ads"} onClick={() => openView("ads")}>Meta ads</button>
        <button type="button" className={showingForms ? "btn btn-primary" : "btn hover:bg-white"} aria-pressed={showingForms} onClick={() => openView("forms")}>Form responses</button>
      </div>
      <form ref={filterForm} className="mt-5 space-y-4" onKeyDown={submitFiltersOnEnter} onSubmit={(event) => {
        event.preventDefault();
        if (draft.start && draft.end && draft.end < draft.start) {
          setDateError("End date must be on or after start date.");
          return;
        }
        setDateError("");
        setError("");
        setFilters({ ...draft, search: draft.search.trim() });
        if (viewOnApply) openView(viewOnApply);
      }}>
        <DateRangeFilter value={draft} applied={filters} onPreset={chooseDatePreset} onChange={changeDate} error={dateError} />
        <div className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
          <label className="min-w-0 text-xs muted">Person name or phone
            <input type="search" enterKeyHint="go" maxLength={100} value={draft.search} className="field mt-1 block w-full"
              onChange={(event) => updateDraft({ search: event.target.value })} />
          </label>
          <GenderSelect value={draft.gender} onChange={(event) => updateDraft({ gender: event.target.value as Gender })} />
          {!showingForms && <><CallerTypeSelect value={draft.callerType} onChange={(event) => updateDraft({ callerType: event.target.value as CallerType })} />
          <label className="min-w-0 text-xs muted">Business number<select value={encode(draft.number)} className="field mt-1 block w-full" onChange={(event) => updateDraft({ number: decode(event.target.value), campaign: ALL })}>
            <option value="all">All numbers</option>
            {draft.number.mode !== "all" && !report?.numbers.some((row) => encode(selectValue(row.business_number)) === encode(draft.number)) &&
              <option value={encode(draft.number)}>{lineLabel(draft.number.value || null)}</option>}
            {report?.numbers.map((row) => <option key={encode(selectValue(row.business_number))} value={encode(selectValue(row.business_number))}>{[row.label, lineLabel(row.business_number)].filter(Boolean).join(" · ")}</option>)}
          </select></label>
          <label className="min-w-0 text-xs muted">Sarvam campaign<select value={encode(draft.campaign)} className="field mt-1 block w-full" onChange={(event) => updateDraft({ campaign: decode(event.target.value) })}>
            <option value="all">All campaigns</option>
            {draft.campaign.mode !== "all" && !report?.campaigns.some((row) => encode(selectValue(row.campaign_id)) === encode(draft.campaign)) &&
              <option value={encode(draft.campaign)}>{campaignLabel(null, draft.campaign.value || null)}</option>}
            {report?.campaigns.map((row) => <option key={encode(selectValue(row.campaign_id))} value={encode(selectValue(row.campaign_id))}>
              {row.campaign_name || row.campaign_id || "No Sarvam campaign"}
            </option>)}
          </select></label>
          <label className="min-w-0 text-xs muted">Call result<select className="field mt-1 block w-full" value={draft.status} onChange={(event) => updateDraft({ status: event.target.value, campaign: ALL })}>
            <option value="">All results</option><option value="connected">Connected</option><option value="busy">Busy</option><option value="no_answer">No answer</option><option value="failed">Failed</option>
          </select></label></>}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
          <FilterStatus applied={appliedLabels} pending={pending && !dateError} applying={totalsUpdating && !pending} staged={stagedLabels} />
          {hasFilters && <button className="btn btn-ghost" type="button" onClick={() => {
            updateDraft(INITIAL);
            setViewOnApply(null);
            setDateError("");
          }}>Reset filters</button>}
          <button className="btn btn-primary min-h-11 min-w-24" type="submit">Apply</button>
        </div>
      </form>
    </section>

    {!showingForms && error && <p role="alert" className="panel p-4 text-sm text-rose-700">{error}</p>}
    {totalsUpdating && <p className="panel p-5 text-sm font-semibold text-black" role="status">Loading call totals…</p>}
    {!showingForms && totals &&
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(([label, value, context]) => <div key={label} className="panel p-5">
          <dt className="label">{label}</dt><dd className="text-3xl font-bold text-black tnum mt-2">{value}</dd><dd className="text-xs font-semibold text-black mt-2">{context}</dd>
        </div>)}
      </dl>
    }

    {view === "calls" && report && <div className={inbound ? "grid gap-4 xl:grid-cols-[minmax(230px,0.65fr)_minmax(0,1.35fr)]" : ""}>
      {inbound && <section className="panel overflow-hidden">
        <h2 className="font-semibold px-5 pt-5 pb-3">Business numbers · before line, campaign, status and ad filters</h2>
        <div className="max-h-72 overflow-y-auto">
          <table className="tbl w-full text-left"><thead><tr><th>Number</th><th className="num">Calls</th><th className="num">People</th></tr></thead>
            <tbody>{report.numbers.map((row) => {
              const choice = selectValue(row.business_number);
              const active = encode(choice) === encode(filters.number);
              return <tr key={encode(choice)} className={active ? "bg-teal-50" : ""}>
                <td><button type="button" aria-pressed={active} className="font-semibold text-teal-800 hover:underline" onClick={() => updateDraft({ number: encode(draft.number) === encode(choice) ? ALL : choice, campaign: ALL })}>{row.label || lineLabel(row.business_number)}</button>
                  {row.label && <div className="text-xs muted mono">{lineLabel(row.business_number)}</div>}</td>
                <td className="num">{nf(row.calls)}</td><td className="num">{nf(row.people)}</td>
              </tr>;
            })}</tbody>
          </table>
          {!report.numbers.length && <p className="text-sm muted p-5">No calls in these dates.</p>}
        </div>
      </section>}
      <section className="panel overflow-hidden">
        <div className="flex flex-wrap justify-between items-center gap-2 px-5 pt-5 pb-3">
          <h2 className="font-semibold">Sarvam campaigns · before campaign and ad filters</h2>
          {filters.campaign.mode !== "all" && <button type="button" className="btn btn-ghost" onClick={() => updateDraft({ campaign: ALL })}>Clear campaign filter</button>}
        </div>
        <div className="max-h-80 overflow-auto">
          <table className="tbl w-full text-left min-w-[560px]"><thead><tr><th>Campaign</th><th className="num">Calls</th><th className="num">People</th><th className="num">Connected</th>{!inbound && <><th className="num">Uploaded</th><th className="num">Called back</th></>}</tr></thead>
            <tbody>{report.campaigns.map((row) => {
              const choice = selectValue(row.campaign_id);
              const active = encode(choice) === encode(filters.campaign);
              return <tr key={encode(choice)} className={active ? "bg-teal-50" : ""}>
                <td><button type="button" aria-pressed={active} className="font-semibold text-teal-800 text-left hover:underline" onClick={() => updateDraft({ campaign: encode(draft.campaign) === encode(choice) ? ALL : choice })}>{campaignLabel(row.campaign_name, row.campaign_id)}</button>
                  {!row.campaign_name && row.campaign_id && <div className="text-xs muted mono break-all">{row.campaign_id}</div>}</td>
                <td className="num">{nf(row.calls)}</td><td className="num">{nf(row.people)}</td><td className="num">{nf(row.connected)}</td>
                {!inbound && <><td className="num">{row.campaign_name ? nf(row.uploaded_contacts) : "—"}</td><td className="num">{nf(row.people_who_called_back)}</td></>}
              </tr>;
            })}</tbody>
          </table>
          {!report.campaigns.length && <p className="text-sm muted p-5">No campaigns or calls for these filters.</p>}
        </div>
      </section>
    </div>}

    <section className="panel overflow-hidden scroll-mt-4">
      {(view !== "forms" || applied.ad.mode !== "all") && <div className="px-5 py-3 border-b border-stone-100 flex flex-wrap items-center gap-2">
        {view === "calls" && <h2 className="font-semibold mr-auto">{filters.ad.mode === "exact" || filters.ad.mode === "unnamed" ? "Matched calls" : "Call records"}</h2>}
        {view !== "forms" && filters.campaign.mode !== "all" && <span className="chip bg-stone-100">{campaignLabel(activeCampaign?.campaign_name ?? null, filters.campaign.value || null)}</span>}
        {applied.ad.mode !== "all" && <button type="button" className="btn btn-ghost" onClick={() => updateDraft({ ad: ALL, answer: null })}>
          {applied.ad.mode === "unmatched" ? "No prior Meta form match" : adLabel(applied.ad.value)} <span className="ml-2" aria-hidden="true">×</span><span className="sr-only"> Clear ad filter</span>
        </button>}
        {showingForms && <button type="button" className="btn btn-ghost" onClick={() => openView("calls")}>Matched calls</button>}
        {view === "calls" && filters.ad.mode === "all" && <button type="button" className="btn btn-ghost" onClick={() => updateDraft({ ad: { mode: "unmatched", value: "" } })}>Calls without a prior Meta form</button>}
        {view === "ads" && <p className="text-xs muted">Calls are matched to the person’s latest form before the call.</p>}
      </div>}
      {view === "trends"
        ? (totals && !error ? <CallTrends direction="outbound" report={report?.periods ? report as CallSummary & TrendReport : null} /> : null)
        : <Results key={JSON.stringify([direction, view, applied])} direction={direction} filters={applied} view={view}
          refresh={refresh} onCall={setSelectedCall} onAd={chooseAd} draftAnswer={draft.answer}
          onSelectAnswer={(answer) => updateDraft({ answer })} />}
    </section>
    {selectedCall && <CallDetails key={selectedCall} id={selectedCall} onClose={() => setSelectedCall(null)} onCall={setSelectedCall} />}
  </div>;
}

export function RecentInboundCalls({ range }: { range: DateRange & { caller_type: CallerType; gender: Gender } }) {
  const [selectedCall, setSelectedCall] = useState<string | null>(null);
  const filters = useMemo<Filters>(() => ({
    ...INITIAL, start: range.start, end: range.end, callerType: range.caller_type, gender: range.gender,
  }), [range]);
  return <>
    <Results direction="inbound" filters={filters} view="calls" refresh={0} onCall={setSelectedCall} />
    {selectedCall && <CallDetails key={selectedCall} id={selectedCall} onClose={() => setSelectedCall(null)} onCall={setSelectedCall} />}
  </>;
}

function Results({ direction, filters, view, refresh, onCall, onAd, draftAnswer = null, onSelectAnswer }: {
  direction: Direction; filters: Filters; view: ResultsView; refresh: number; onCall: (id: string) => void;
  onAd?: (ad: string | null, target: "calls" | "forms") => void;
  draftAnswer?: FormAnswerFilter | null;
  onSelectAnswer?: (answer: FormAnswerFilter | null) => void;
}) {
  const [page, setPage] = useState(1);
  const answer = view === "forms" ? filters.answer : null;
  const [result, setResult] = useState<(CallPage<CallRow | MetaAdGroup | MetaLead> & Partial<FormAnswerSummary> & { answer: FormAnswerFilter | null }) | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    inboundApi<CallPage<CallRow | MetaAdGroup | MetaLead> & Partial<FormAnswerSummary>>({ action: "calls_page", ...payload(direction, filters), view, page, answer })
      .then((data) => {
        if (!active) return;
        if (page > data.pagination.total_pages) setPage(data.pagination.total_pages);
        setResult({ ...data, answer });
        setError("");
      }).catch((error) => { if (active) setError(errorText(error)); });
    return () => { active = false; };
  }, [direction, filters, view, page, refresh, answer]);

  if (error) return <p role="alert" className="text-sm text-rose-700 p-5">{error}</p>;
  if (!result) return <p role="status" className="text-sm muted p-5">Loading records…</p>;
  const pending = result.pagination.page !== page || result.answer !== answer;
  if (view !== "forms" && pending) return <p role="status" className="text-sm muted p-5">Loading records…</p>;
  if (view !== "forms" && !result.data.length) return <p className="text-sm muted p-5">No {view === "calls" ? "calls" : "Meta ads"} for this selection.</p>;
  const selectAnswer = (next: FormAnswerFilter | null) => {
    onSelectAnswer?.(next?.field === draftAnswer?.field && next?.value === draftAnswer?.value ? null : next);
  };
  return <>
    {view === "calls" && <div className="overflow-x-auto"><table className="tbl w-full text-left min-w-[840px]">
      <thead><tr><th>Person</th><th>Call time (IST)</th><th>Business number</th><th>Sarvam campaign</th><th>Meta ad from prior form</th><th>Result</th></tr></thead>
      <tbody>{(result.data as CallRow[]).map((row) => <tr key={row.id}>
        <td><button type="button" onClick={() => onCall(row.id)} className="group block min-h-10 text-left">
          <span className="block font-semibold group-hover:underline">{row.name || row.phone_number || "Unknown caller"}</span>
          {row.name && row.phone_number && <span className="text-xs muted mono block">{row.phone_number}</span>}
          <span className="text-xs text-teal-800 font-medium">View call <span aria-hidden="true">→</span></span>
        </button></td>
        <td className="text-xs">{timestamp(row.at)}</td>
        <td className="text-xs mono">{lineLabel(row.business_number)}</td>
        <td>{campaignLabel(row.campaign_name, row.campaign_id)}
          {!row.campaign_name && row.campaign_id && <div className="text-xs muted mono break-all">{row.campaign_id}</div>}
          {row.campaign_source === "callback" && <span className="text-xs text-teal-800">Via earlier outbound call</span>}</td>
        <td>{row.meta_lead_id ? (onAd ? <button type="button" className="text-teal-800 hover:underline text-left min-h-9" onClick={() => onAd(row.ad_name, "calls")}>{adLabel(row.ad_name)}</button> : adLabel(row.ad_name)) :
          <span className="text-xs muted">{row.has_meta_form ? "Linked form · no prior match" : "No linked Meta form"}</span>}</td>
        <td><span className={`chip ${RESULT_COLORS[row.connectivity_status] || "bg-stone-100 text-stone-700"}`}>{pretty(row.connectivity_status)}</span>
          {row.duration_sec != null && <div className="mt-1 text-xs muted">{dur(row.duration_sec)}</div>}</td>
      </tr>)}</tbody>
    </table></div>}
    {view === "ads" && onAd && <div className="overflow-x-auto"><table className="tbl w-full text-left min-w-[660px]">
      <thead><tr><th>Meta ad name</th><th>Meta campaign</th><th className="num">Forms</th><th className="num">Matched calls</th><th className="num">People on calls</th><th className="num">Connected</th></tr></thead>
      <tbody>{(result.data as MetaAdGroup[]).map((row) => <tr key={row.ad_name === null ? "unnamed:" : `ad:${row.ad_name}`}>
        <td><button type="button" className="font-semibold text-teal-800 text-left hover:underline" onClick={() => onAd(row.ad_name, row.forms ? "forms" : "calls")}>{adLabel(row.ad_name)}</button></td>
        <td className="text-xs muted">{row.meta_campaigns.join(" · ") || "—"}</td>
        <td className="num"><div className="tnum">{nf(row.forms)}</div>{row.forms > 0 && <button type="button" className="text-xs text-teal-800 font-semibold min-h-8 hover:underline" onClick={() => onAd(row.ad_name, "forms")} aria-label={`View answers for ${adLabel(row.ad_name)}`}>View answers</button>}</td>
        <td className="num"><div className="tnum">{nf(row.calls)}</div>{row.calls > 0 && <button type="button" className="text-xs text-teal-800 font-semibold min-h-8 hover:underline" onClick={() => onAd(row.ad_name, "calls")} aria-label={`View calls with prior forms for ${adLabel(row.ad_name)}`}>View calls</button>}</td>
        <td className="num">{nf(row.people)}</td><td className="num">{nf(row.connected)}</td>
      </tr>)}</tbody>
    </table></div>}
    {view === "forms" && <>
      {result.answer_breakdowns && <MetaFormSummary summary={{
        answer_breakdowns: result.answer_breakdowns, linked_people: result.linked_people ?? 0,
        summary_total: result.summary_total ?? result.pagination.total_records,
      }} selected={draftAnswer} onSelect={selectAnswer} />}
      <div className="p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Individual responses {!pending && <span className="muted text-xs font-normal ml-1">{nf(result.pagination.total_records)}</span>}</h3>
          {answer && <button type="button" className="btn btn-ghost text-xs" onClick={() => selectAnswer(null)} aria-label="Clear answer filter">
            {answer.value.replaceAll("_", " ")} <span className="ml-2" aria-hidden="true">×</span>
          </button>}
        </div>
        {pending ? <p role="status" className="text-sm muted">Loading responses…</p> : result.data.length
          ? <MetaLeadForms forms={result.data as MetaLead[]} expanded />
          : <p className="text-sm muted">No submissions for this selection.</p>}
      </div>
    </>}
    {!pending && result.pagination.total_records > 0 && <div className="p-4 sm:px-5 border-t border-stone-100">
      {view !== "forms" && <p className="text-xs muted mb-2">{nf(result.pagination.total_records)} {view === "ads" ? "ads" : "calls"}</p>}
      <Pagination page={page} totalPages={result.pagination.total_pages} onChange={setPage} />
    </div>}
  </>;
}

export function CallTrends({ direction, report }: { direction: Direction; report: TrendReport | null }) {
  const inbound = direction === "inbound";
  const chart = useMemo<ChartConfiguration<"bar"> | null>(() => {
    if (!report?.periods.length) return null;
    const formatter = report.cadence === "month" ? MONTH_DATE : SHORT_DATE;
    return {
      type: "bar",
      data: {
        labels: report.periods.map(({ period }) => formatter.format(new Date(period))),
        datasets: TREND_OUTCOMES
          .filter(({ key }) => report.periods.some((period) => period[key] > 0))
          .map(({ key, label, color }) => ({ label, data: report.periods.map((period) => period[key]), backgroundColor: color })),
      },
      options: {
        maintainAspectRatio: false,
        scales: {
          x: { stacked: true, grid: { display: false }, ticks: { color: "#000", maxTicksLimit: 12 } },
          y: { stacked: true, beginAtZero: true, ticks: { color: "#000", precision: 0 } },
        },
        plugins: { legend: { position: "bottom", labels: { color: "#000" } }, tooltip: { mode: "index", intersect: false } },
      },
    };
  }, [report]);

  if (!report) return <p role="status" className="p-5 text-sm muted">Loading trends…</p>;
  if (!chart) return <p className="p-5 text-sm muted">{report.undated ? "No dated calls for this selection." : "No calls for this selection."}</p>;
  const showOther = report.periods.some((period) => period.other > 0);
  return <>
    <section className="p-5 sm:p-6">
      <h2 className="font-semibold">{TREND_LABELS[report.cadence]} {inbound ? "inbound calls" : "outbound attempts"} (IST)</h2>
      <p className="mt-1 mb-4 text-xs muted">Each call counts once, including repeat attempts. Duplicates are excluded.
        {report.cadence !== "day" && " First and last periods may be partial."}
        {report.undated > 0 && ` ${nf(report.undated)} undated calls are included in totals only.`}
      </p>
      <div className="[&_.chartbox]:h-72"><ChartCanvas config={chart} /></div>
    </section>
    <details className="border-t border-stone-200">
      <summary className="cursor-pointer p-5 text-sm font-semibold">Period breakdown</summary>
      <div className="overflow-x-auto"><table className="tbl w-full min-w-[620px] text-left">
        <thead><tr><th>{report.cadence === "week" ? "Week of" : "Period"}</th><th className="num">{inbound ? "Calls" : "Attempts"}</th><th className="num">Connected</th><th className="num">Connected %</th><th className="num">No answer</th><th className="num">Busy</th><th className="num">Failed</th>{showOther && <th className="num">Other</th>}</tr></thead>
        <tbody>{report.periods.map((period) => <tr key={period.period}>
          <td>{(report.cadence === "month" ? MONTH_DATE : FULL_DATE).format(new Date(period.period))}</td>
          <td className="num">{nf(period.calls)}</td><td className="num">{nf(period.connected)}</td>
          <td className="num">{period.calls ? `${pct(period.connected, period.calls)}%` : "—"}</td>
          <td className="num">{nf(period.no_answer)}</td><td className="num">{nf(period.busy)}</td><td className="num">{nf(period.failed)}</td>
          {showOther && <td className="num">{nf(period.other)}</td>}
        </tr>)}</tbody>
      </table></div>
    </details>
  </>;
}

type CallDetailRecord = Pick<CallRow, "id" | "name" | "phone_number" | "business_number" | "campaign_name" | "campaign_id" | "campaign_source" | "meta_lead_id"> & {
  direction: Direction; attempted_at: string | null; created_at: string; callback_of_call_id: string | null;
};

function CallDetails({ id, onClose, onCall }: { id: string; onClose: () => void; onCall: (id: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<{ call: CallDetailRecord; meta_forms: MetaLead[] } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  useEffect(() => {
    let active = true;
    inboundApi<{ call: CallDetailRecord; meta_forms: MetaLead[] }>({ action: "call_detail", call_id: id })
      .then((result) => { if (active) setData(result); })
      .catch((error) => { if (active) setError(errorText(error)); });
    return () => { active = false; };
  }, [id]);

  const call = data?.call;
  return <dialog ref={dialog} onCancel={(event) => { event.preventDefault(); onClose(); }} className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-dvh w-full max-w-3xl overflow-y-auto bg-white text-stone-900 shadow-2xl backdrop:bg-stone-950/30" aria-labelledby="call-detail-heading">
    <div className="sticky top-0 z-10 px-5 py-4 border-b border-stone-200 bg-white flex justify-between items-center gap-2">
      <div><p className="label">{call ? `${pretty(call.direction)} call` : "Call detail"}</p><h2 id="call-detail-heading" className="text-xl font-semibold mt-1">{call?.name || call?.phone_number || "Call detail"}</h2></div>
      <button type="button" className="btn btn-ghost min-h-11" onClick={onClose} autoFocus>Close</button>
    </div>
    <div className="p-5 space-y-6">
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      {!call && !error && <p role="status" className="text-sm muted">Loading call detail…</p>}
      {call && data && <>
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
          <div><dt className="label">Person’s phone</dt><dd className="mt-1">{call.phone_number || "—"}</dd></div>
          <div><dt className="label">Business number</dt><dd className="mt-1">{lineLabel(call.business_number)}</dd></div>
          <div><dt className="label">Call time (IST)</dt><dd className="mt-1">{timestamp(call.attempted_at || call.created_at)}</dd></div>
          <div><dt className="label">Sarvam campaign</dt><dd className="mt-1">{campaignLabel(call.campaign_name, call.campaign_id)}</dd>
            {!call.campaign_name && call.campaign_id && <dd className="mono text-xs muted break-all">{call.campaign_id}</dd>}
            {call.campaign_source === "callback" && <dd className="text-xs text-teal-800">Via earlier outbound call</dd>}
          </div>
        </dl>
        {call.callback_of_call_id && <button type="button" className="btn btn-ghost" onClick={() => onCall(call.callback_of_call_id!)}>Open earlier outbound call</button>}
        <CallCard l={call} />
        <section><h3 className="font-semibold mb-2">Meta forms</h3>
          <MetaLeadForms forms={data.meta_forms} matchedId={call.meta_lead_id} />
        </section>
      </>}
    </div>
  </dialog>;
}
