"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ChartConfiguration } from "chart.js";
import ChartCanvas from "@/components/ChartCanvas";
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
type Filters = { start: string; end: string; search: string; status: string; number: Selection; campaign: Selection; ad: AdSelection };

const ALL = { mode: "all", value: "" } as const;
const DATE_PRESETS = [{ label: "Today", days: 1 }, { label: "Last 7 days", days: 7 }, { label: "Last 30 days", days: 30 }, { label: "All time", days: 0 }];
const IST_DATE = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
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
type TrendReport = { cadence: "day" | "week" | "month"; periods: TrendPeriod[] };
const TREND_LABELS = { day: "Daily", week: "Weekly", month: "Monthly" };
const SHORT_DATE = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });
const FULL_DATE = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const MONTH_DATE = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", month: "short", year: "numeric" });
const INITIAL_SEARCH = { start: "", end: "", search: "" };
const INITIAL: Filters = { ...INITIAL_SEARCH, status: "", number: ALL, campaign: ALL, ad: ALL };
const encode = (value: Selection | AdSelection) => value.mode === "exact" ? `exact:${value.value}` : value.mode;
const decode = (value: string): Selection => value.startsWith("exact:") ? { mode: "exact", value: value.slice(6) }
  : value === "unknown" ? { mode: "unknown", value: "" } : ALL;
const selectValue = (value: string | null): Selection => value === null ? { mode: "unknown", value: "" } : { mode: "exact", value };
const errorText = (error: unknown) => error instanceof Error ? error.message : "Could not load call insights";

function dateRange(days: number) {
  if (!days) return { start: "", end: "" };
  const now = Date.now();
  return { start: IST_DATE.format(now - (days - 1) * 86_400_000), end: IST_DATE.format(now) };
}

function payload(direction: Direction, filters: Filters) {
  return {
    direction,
    filters: {
      start: filters.start, end: filters.end, search: filters.search, status: filters.status,
      line_mode: filters.number.mode, number: filters.number.value,
      campaign_mode: filters.campaign.mode, campaign_id: filters.campaign.value,
      ad_mode: filters.ad.mode, ad_name: filters.ad.value,
    },
  };
}

export default function CallExplorer({ direction }: { direction: Direction }) {
  const [draft, setDraft] = useState(INITIAL_SEARCH);
  const [filters, setFilters] = useState(INITIAL);
  const [datePreset, setDatePreset] = useState<number | null>(0);
  const [view, setView] = useState<View>("calls");
  const [report, setReport] = useState<CallSummary | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState("");
  const [dateError, setDateError] = useState("");
  const [selectedCall, setSelectedCall] = useState<string | null>(null);
  const records = useRef<HTMLElement>(null);
  const inbound = direction === "inbound";
  const showingForms = view === "forms";

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") setRefresh((value) => value + 1);
    }, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (showingForms) return;
    let active = true;
    inboundApi<CallSummary>({ action: "calls_summary", ...payload(direction, filters) })
      .then((data) => { if (active) { setReport(data); setError(""); } })
      .catch((error) => { if (active) setError(errorText(error)); });
    return () => { active = false; };
  }, [direction, filters, refresh, showingForms]);

  const scrollToRecords = () => {
    window.requestAnimationFrame(() => records.current?.scrollIntoView({ block: "start" }));
  };

  const chooseAd = (ad: string | null, target: "calls" | "forms") => {
    setFilters({ ...filters, ad: ad === null ? { mode: "unnamed", value: "" } : { mode: "exact", value: ad } });
    setView(target);
    scrollToRecords();
  };

  const openForms = () => {
    if (filters.ad.mode === "unmatched") setFilters({ ...filters, ad: ALL });
    setView("forms");
  };

  const applyDatePreset = (days: number) => {
    const dates = dateRange(days);
    setDraft({ ...draft, ...dates });
    setFilters({ ...filters, ...dates });
    setDatePreset(days);
    setDateError("");
  };

  const totals = report?.totals;
  const metrics = totals ? [
    [inbound ? "Inbound calls" : "Outbound attempts", nf(totals.calls), `${nf(totals.people)} people`],
    ["Connected", nf(totals.connected), `${pct(totals.connected, totals.calls)}% of calls`],
    inbound ? ["Repeat callers", nf(totals.repeat_people), `${nf(totals.callbacks)} callbacks`]
      : ["People who called back", nf(totals.people_who_called_back), `${nf(totals.no_answer)} no answer · ${nf(totals.busy)} busy · ${nf(totals.failed)} failed`],
    ["Calls with a prior Meta form", nf(totals.prior_form_matches), `${nf(totals.linked_form_calls)} calls from people with any linked form`],
  ] : [];
  const activeCampaign = report?.campaigns.find((item) => item.campaign_id === filters.campaign.value);
  const otherFilters = filters.ad.mode !== "all" ||
    (!showingForms && (filters.status || filters.number.mode !== "all" || filters.campaign.mode !== "all"));

  return <div className="space-y-5">
    <section className="panel p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{showingForms ? "Meta form responses" : view === "ads" ? "Meta ads" : view === "trends" ? "Outbound trends" : inbound ? "Inbound calls" : "Outbound calls"}</h1>
        <button type="button" className="btn btn-ghost" onClick={() => setRefresh((value) => value + 1)}>Refresh</button>
      </div>
      <div role="group" aria-label="Insights data" className="mt-4 flex flex-wrap items-center gap-1 rounded-lg bg-stone-100 p-1 w-fit">
        <button type="button" className={view === "calls" ? "btn btn-primary" : "btn hover:bg-white"} aria-pressed={view === "calls"} onClick={() => setView("calls")}>
          {filters.ad.mode === "exact" || filters.ad.mode === "unnamed" ? "Matched calls" : "Calls"}
        </button>
        {!inbound && <button type="button" className={view === "trends" ? "btn btn-primary" : "btn hover:bg-white"} aria-pressed={view === "trends"} onClick={() => setView("trends")}>Trends</button>}
        <button type="button" className={view === "ads" ? "btn btn-primary" : "btn hover:bg-white"} aria-pressed={view === "ads"} onClick={() => setView("ads")}>Meta ads</button>
        <button type="button" className={showingForms ? "btn btn-primary" : "btn hover:bg-white"} aria-pressed={showingForms} onClick={openForms}>Form responses</button>
      </div>
      <form className="mt-5 flex flex-wrap items-end gap-3" onSubmit={(event) => {
        event.preventDefault();
        if (draft.start && draft.end && draft.end < draft.start) {
          setDateError("End date must be on or after start date.");
          return;
        }
        setDateError("");
        if (draft.start !== filters.start || draft.end !== filters.end) setDatePreset(draft.start || draft.end ? null : 0);
        setFilters({ ...filters, ...draft });
      }}>
        <div role="group" aria-label="Date range (IST)" className="flex w-full flex-wrap items-center gap-1.5 text-xs">
          {DATE_PRESETS.map(({ label, days }) => {
            const active = datePreset === days;
            return <button type="button" key={days} aria-pressed={active} onClick={() => applyDatePreset(days)}
              className={`rounded-full border px-3 py-1.5 font-medium ${active ? "border-teal-200 bg-teal-50 text-teal-900" : "border-stone-200 text-stone-700 hover:border-stone-400"}`}>{label}</button>;
          })}
        </div>
        <label className="text-xs muted">From (IST)<input type="date" value={draft.start} className="field block mt-1" onChange={(event) => setDraft({ ...draft, start: event.target.value })} /></label>
        <label className="text-xs muted">To<input type="date" value={draft.end} className="field block mt-1" onChange={(event) => setDraft({ ...draft, end: event.target.value })} /></label>
        <label className="text-xs muted">Person name or phone<input type="search" maxLength={100} value={draft.search} className="field block mt-1 min-w-44" onChange={(event) => setDraft({ ...draft, search: event.target.value })} /></label>
        <button className="btn btn-primary" type="submit">Apply</button>
        {!showingForms && <><label className="text-xs muted">Business number<select value={encode(filters.number)} className="field block mt-1" onChange={(event) => setFilters({ ...filters, number: decode(event.target.value), campaign: ALL })}>
          <option value="all">All numbers</option>
          {filters.number.mode !== "all" && !report?.numbers.some((row) => encode(selectValue(row.business_number)) === encode(filters.number)) &&
            <option value={encode(filters.number)}>{lineLabel(filters.number.value)}</option>}
          {report?.numbers.map((row) => <option key={encode(selectValue(row.business_number))} value={encode(selectValue(row.business_number))}>{[row.label, lineLabel(row.business_number)].filter(Boolean).join(" · ")}</option>)}
        </select></label>
        <label className="text-xs muted">Sarvam campaign<select value={encode(filters.campaign)} className="field block mt-1 max-w-56" onChange={(event) => setFilters({ ...filters, campaign: decode(event.target.value) })}>
          <option value="all">All campaigns</option>
          {filters.campaign.mode !== "all" && !report?.campaigns.some((row) => encode(selectValue(row.campaign_id)) === encode(filters.campaign)) &&
            <option value={encode(filters.campaign)}>{campaignLabel(null, filters.campaign.value || null)}</option>}
          {report?.campaigns.map((row) => <option key={encode(selectValue(row.campaign_id))} value={encode(selectValue(row.campaign_id))}>
            {row.campaign_name || row.campaign_id || "No Sarvam campaign"}
          </option>)}
        </select></label>
        <label className="text-xs muted">Call result<select className="field block mt-1" value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value, campaign: ALL })}>
          <option value="">All results</option><option value="connected">Connected</option><option value="busy">Busy</option><option value="no_answer">No answer</option><option value="failed">Failed</option>
        </select></label></>}
        {(draft.start || draft.end || draft.search || filters.start || filters.end || filters.search || otherFilters) && <button className="btn btn-ghost" type="button" onClick={() => {
          setDraft(INITIAL_SEARCH);
          setFilters(showingForms ? { ...filters, ...INITIAL_SEARCH, ad: ALL } : INITIAL);
          setDatePreset(0);
          setDateError("");
        }}>Reset filters</button>}
      </form>
      {dateError && <p role="alert" className="text-sm text-rose-700 mt-3">{dateError}</p>}
    </section>

    {!showingForms && error && <p role="alert" className="panel p-4 text-sm text-rose-700">{error}</p>}
    {!showingForms && !report && !error && <p className="panel p-5 text-sm muted">Loading call totals…</p>}
    {!showingForms && totals &&
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(([label, value, context]) => <div key={label} className="panel p-5">
          <dt className="label">{label}</dt><dd className="text-3xl font-semibold tnum mt-2">{value}</dd><dd className="text-xs muted mt-2">{context}</dd>
        </div>)}
      </dl>
    }

    {view === "calls" && report && <div className={inbound ? "grid gap-4 xl:grid-cols-[minmax(230px,0.65fr)_minmax(0,1.35fr)]" : ""}>
      {inbound && <section className="panel overflow-hidden">
        <h2 className="font-semibold px-5 pt-5 pb-3">Business numbers</h2>
        <div className="max-h-72 overflow-y-auto">
          <table className="tbl w-full text-left"><thead><tr><th>Number</th><th className="num">Calls</th><th className="num">People</th></tr></thead>
            <tbody>{report.numbers.map((row) => {
              const choice = selectValue(row.business_number);
              const active = encode(choice) === encode(filters.number);
              return <tr key={encode(choice)} className={active ? "bg-teal-50" : ""}>
                <td><button type="button" aria-pressed={active} className="font-semibold text-teal-800 hover:underline" onClick={() => { setFilters({ ...filters, number: active ? ALL : choice, campaign: ALL }); setView("calls"); }}>{row.label || lineLabel(row.business_number)}</button>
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
          <h2 className="font-semibold">Sarvam campaigns</h2>
          {filters.campaign.mode !== "all" && <button type="button" className="btn btn-ghost" onClick={() => setFilters({ ...filters, campaign: ALL })}>Show all campaigns</button>}
        </div>
        <div className="max-h-80 overflow-auto">
          <table className="tbl w-full text-left min-w-[560px]"><thead><tr><th>Campaign</th><th className="num">Calls</th><th className="num">People</th><th className="num">Connected</th>{!inbound && <><th className="num">Uploaded</th><th className="num">Called back</th></>}</tr></thead>
            <tbody>{report.campaigns.map((row) => {
              const choice = selectValue(row.campaign_id);
              const active = encode(choice) === encode(filters.campaign);
              return <tr key={encode(choice)} className={active ? "bg-teal-50" : ""}>
                <td><button type="button" aria-pressed={active} className="font-semibold text-teal-800 text-left hover:underline" onClick={() => { setFilters({ ...filters, campaign: active ? ALL : choice }); setView("calls"); }}>{campaignLabel(row.campaign_name, row.campaign_id)}</button>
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

    <section ref={records} className="panel overflow-hidden scroll-mt-4">
      {(view !== "forms" || filters.ad.mode !== "all") && <div className="px-5 py-3 border-b border-stone-100 flex flex-wrap items-center gap-2">
        {view === "calls" && <h2 className="font-semibold mr-auto">{filters.ad.mode === "exact" || filters.ad.mode === "unnamed" ? "Matched calls" : "Call records"}</h2>}
        {view !== "forms" && filters.campaign.mode !== "all" && <span className="chip bg-stone-100">{campaignLabel(activeCampaign?.campaign_name ?? null, filters.campaign.value || null)}</span>}
        {filters.ad.mode !== "all" && <button type="button" className="btn btn-ghost" onClick={() => setFilters({ ...filters, ad: ALL })}>
          {filters.ad.mode === "unmatched" ? "No prior Meta form match" : adLabel(filters.ad.value)} <span className="ml-2" aria-hidden="true">×</span><span className="sr-only"> Clear ad filter</span>
        </button>}
        {showingForms && <button type="button" className="btn btn-ghost" onClick={() => { setView("calls"); scrollToRecords(); }}>Matched calls</button>}
        {view === "calls" && filters.ad.mode === "all" && <button type="button" className="btn btn-ghost" onClick={() => setFilters({ ...filters, ad: { mode: "unmatched", value: "" } })}>Calls without a prior Meta form</button>}
        {view === "ads" && <p className="text-xs muted">Calls are matched to the person’s latest form before the call.</p>}
      </div>}
      {view === "trends"
        ? <OutboundTrends key={JSON.stringify(filters)} filters={filters} refresh={refresh} />
        : <Results key={JSON.stringify([direction, view, filters])} direction={direction} filters={filters} view={view} refresh={refresh} onCall={setSelectedCall} onAd={chooseAd} />}
    </section>
    {selectedCall && <CallDetails key={selectedCall} id={selectedCall} onClose={() => setSelectedCall(null)} onCall={setSelectedCall} />}
  </div>;
}

function Results({ direction, filters, view, refresh, onCall, onAd }: {
  direction: Direction; filters: Filters; view: ResultsView; refresh: number; onCall: (id: string) => void;
  onAd: (ad: string | null, target: "calls" | "forms") => void;
}) {
  const [page, setPage] = useState(1);
  const [answer, setAnswer] = useState<FormAnswerFilter | null>(null);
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
    setPage(1);
    setAnswer(next?.field === answer?.field && next?.value === answer?.value ? null : next);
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
        <td>{row.meta_lead_id ? <button type="button" className="text-teal-800 hover:underline text-left min-h-9" onClick={() => onAd(row.ad_name, "calls")}>{adLabel(row.ad_name)}</button> :
          <span className="text-xs muted">{row.has_meta_form ? "Linked form · no prior match" : "No linked Meta form"}</span>}</td>
        <td><span className={`chip ${RESULT_COLORS[row.connectivity_status] || "bg-stone-100 text-stone-700"}`}>{pretty(row.connectivity_status)}</span>
          {row.duration_sec != null && <div className="mt-1 text-xs muted">{dur(row.duration_sec)}</div>}</td>
      </tr>)}</tbody>
    </table></div>}
    {view === "ads" && <div className="overflow-x-auto"><table className="tbl w-full text-left min-w-[660px]">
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
      }} selected={answer} onSelect={selectAnswer} />}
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

function OutboundTrends({ filters, refresh }: { filters: Filters; refresh: number }) {
  const [report, setReport] = useState<TrendReport | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    inboundApi<TrendReport>({ action: "calls_trends", ...payload("outbound", filters) })
      .then((data) => { if (active) { setReport(data); setError(""); } })
      .catch((error) => { if (active) setError(errorText(error)); });
    return () => { active = false; };
  }, [filters, refresh]);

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
        scales: { x: { stacked: true, grid: { display: false }, ticks: { maxTicksLimit: 12 } }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } } },
        plugins: { legend: { position: "bottom" }, tooltip: { mode: "index", intersect: false } },
      },
    };
  }, [report]);

  if (error) return <p role="alert" className="p-5 text-sm text-rose-700">{error}</p>;
  if (!report) return <p role="status" className="p-5 text-sm muted">Loading trends…</p>;
  if (!chart) return <p className="p-5 text-sm muted">No outbound calls for this selection.</p>;
  const showOther = report.periods.some((period) => period.other > 0);
  return <>
    <section className="p-5 sm:p-6">
      <h2 className="mb-4 font-semibold">{TREND_LABELS[report.cadence]} outbound attempts (IST)</h2>
      <div className="[&_.chartbox]:h-72"><ChartCanvas config={chart} /></div>
    </section>
    <details className="border-t border-stone-200">
      <summary className="cursor-pointer p-5 text-sm font-semibold">Period breakdown</summary>
      <div className="overflow-x-auto"><table className="tbl w-full min-w-[620px] text-left">
        <thead><tr><th>{report.cadence === "week" ? "Week of" : "Period"}</th><th className="num">Attempts</th><th className="num">Connected</th><th className="num">Connected %</th><th className="num">No answer</th><th className="num">Busy</th><th className="num">Failed</th>{showOther && <th className="num">Other</th>}</tr></thead>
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
