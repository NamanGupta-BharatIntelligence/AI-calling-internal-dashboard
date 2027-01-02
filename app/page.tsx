"use client";

import { useEffect, useState } from "react";
import CallerTypeSelect, { type CallerType } from "@/components/CallerTypeSelect";
import CallExplorer, { RecentInboundCalls, CallTrends, type TrendReport } from "@/components/CallExplorer";
import DateRangeFilter, { type DateRange } from "@/components/DateRangeFilter";
import FilterStatus, { dateFilterLabel, submitFiltersOnEnter, useAutoApplyFilters } from "@/components/FilterStatus";
import GenderSelect, { type Gender } from "@/components/GenderSelect";
import { dur, nf, pct, pretty } from "@/lib/format";
import { inboundApi } from "@/lib/inbound";

type InboundTrends = TrendReport & {
  totals: { calls: number; people: number; connected: number; repeat_callers: number; talk_seconds: number; most_calls: number | null };
  by_hour: { hour: number; calls: number }[];
};

const minutes = (seconds: number) => (Number(seconds) / 60).toFixed(1);

export default function InsightsPage() {
  const [view, setView] = useState<"inbound" | "outbound" | "trends" | "recent">("inbound");
  return <div className="insights-content space-y-5">
    <nav className="flex flex-wrap gap-x-5 gap-y-1 border-b border-stone-200" aria-label="Insights views">
      {([["inbound", "Inbound"], ["outbound", "Outbound"], ["trends", "Inbound trends"], ["recent", "Most recent calls"]] as const).map(([key, label]) =>
        <button type="button" key={key} onClick={() => setView(key)} aria-pressed={key === view} className={`border-b-2 px-2 pb-3 text-sm font-semibold ${key === view ? "border-teal-700 text-teal-800" : "border-transparent muted"}`}>{label}</button>)}
    </nav>
    {view === "trends" || view === "recent"
      ? <InboundActivity key={view} view={view} />
      : <CallExplorer key={view} direction={view} />}
  </div>;
}

function InboundActivity({ view }: { view: "trends" | "recent" }) {
  const [draft, setDraft] = useState<DateRange & { caller_type: CallerType; gender: Gender }>({ start: "", end: "", caller_type: "", gender: "" });
  const [range, setRange] = useState(draft);
  const [data, setData] = useState<InboundTrends | null>(null);
  const [error, setError] = useState("");
  const [dateError, setDateError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (view !== "trends") return;
    let active = true;
    inboundApi<InboundTrends>({ action: "calls_trends", direction: "inbound", filters: range })
      .then((j) => { if (active) { if (!j.totals) throw new Error("Trend metrics require the updated dashboard API."); setData(j); setError(""); setLoading(false); } })
      .catch((e) => { if (active) { setData(null); setError(e.message); setLoading(false); } });
    return () => { active = false; };
  }, [range, view]);
  const apply = () => {
    if (draft.start && draft.end && draft.end < draft.start) { setDateError("End date must be on or after start date."); return; }
    setDateError("");
    setError("");
    setLoading(true); setRange({ ...draft });
  };
  const pending = draft.start !== range.start || draft.end !== range.end || draft.caller_type !== range.caller_type || draft.gender !== range.gender;
  const filterForm = useAutoApplyFilters(draft, pending);
  const appliedLabels = [dateFilterLabel(range), range.caller_type && `Caller type · ${pretty(range.caller_type)}`, range.gender && `Gender · ${pretty(range.gender)}`].filter(Boolean);
  const t = data?.totals;
  const busiest = data?.by_hour.length ? [...data.by_hour].sort((a, b) => b.calls - a.calls)[0] : null;

  return <div className="space-y-8">
    <section className="space-y-4">
      <div className="max-w-2xl">
        <p className="label text-teal-700 uppercase tracking-[0.14em]">Inbound · all agents</p>
        <h1 className="text-2xl font-semibold tracking-tight mt-2">{view === "recent" ? "Most recent calls" : "Inbound trends"}</h1>
      </div>
      <form ref={filterForm} className="panel space-y-4 p-4" onKeyDown={submitFiltersOnEnter} onSubmit={(event) => { event.preventDefault(); apply(); }}>
        <DateRangeFilter value={draft} applied={range} onPreset={(value) => {
          setDraft((current) => ({ ...current, ...value })); setDateError("");
        }} onChange={(field, value) => {
          setDraft((current) => ({ ...current, [field]: value })); setDateError("");
        }} error={dateError} />
        <div className="grid max-w-xl gap-3 sm:grid-cols-2">
          <CallerTypeSelect value={draft.caller_type} onChange={(event) => {
            const caller_type = event.target.value as CallerType;
            setDraft((current) => ({ ...current, caller_type }));
          }} />
          <GenderSelect value={draft.gender} onChange={(event) => {
            const gender = event.target.value as Gender;
            setDraft((current) => ({ ...current, gender }));
          }} />
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
          <FilterStatus applied={appliedLabels} pending={pending && !dateError} applying={!pending && view === "trends" && loading} />
          {(pending || appliedLabels.length > 0) && <button className="btn btn-ghost" type="button" onClick={() => {
            setDraft({ start: "", end: "", caller_type: "", gender: "" }); setDateError("");
          }}>Reset filters</button>}
          <button className="btn btn-primary min-h-11 min-w-24" type="submit">Apply</button>
        </div>
      </form>
    </section>

    {error && <div className="panel p-4 text-sm text-rose-700">{error}</div>}
    {view === "recent" ? <section className="panel overflow-hidden">
      <RecentInboundCalls key={JSON.stringify(range)} range={range} />
    </section> : loading ? <div className="panel p-12 text-center text-sm muted">Loading insights…</div> : data && t ? <>
      <section className="relative overflow-hidden rounded-2xl border border-teal-100 bg-white p-7 sm:p-9">
        <div className="absolute right-0 top-0 h-full w-1/3 bg-gradient-to-l from-teal-50/80 to-transparent pointer-events-none" />
        <div className="relative">
          <div className="flex flex-wrap justify-between gap-6 items-start"><div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-700">Inbound activity</p>
            <div className="flex items-baseline gap-3 mt-3"><span className="text-5xl sm:text-6xl font-bold text-black tracking-tight tnum leading-none">{nf(t.calls)}</span><span className="text-lg text-stone-500">calls</span></div>
            <p className="text-sm text-stone-600 mt-4"><span className="font-bold text-black">{nf(t.people)} linked profiles</span>. Call totals also include calls without a profile.</p>
          </div><div className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800">{range.start || range.end ? "Selected dates · IST" : "All time · IST"}</div></div>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="panel p-6"><p className="label uppercase tracking-wider">Repeat callers</p><div className="text-3xl font-bold text-black tnum mt-4">{nf(t.repeat_callers)}</div><p className="text-xs muted mt-2">{pct(t.repeat_callers, t.people)}% of people called again</p></div>
        <div className="panel p-6"><p className="label uppercase tracking-wider">Time on calls</p><div className="text-3xl font-bold text-black tnum mt-4">{minutes(t.talk_seconds)} <span className="text-base font-medium text-stone-500">min</span></div><p className="text-xs muted mt-2">Connected call duration, both sides</p></div>
        <div className="panel p-6"><p className="label uppercase tracking-wider">Average connected call</p><div className="text-3xl font-bold text-black tnum mt-4">{dur(t.connected ? Number(t.talk_seconds) / t.connected : null)}</div><p className="text-xs muted mt-2">Across {nf(t.connected)} connected calls</p></div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.8fr)_minmax(280px,1fr)] gap-4">
        <div className="panel min-w-0 overflow-hidden"><CallTrends direction="inbound" report={data} /></div>
        <div className="panel p-6 flex flex-col"><h2 className="font-semibold text-base">Calling patterns</h2>
          <div className="mt-6 divide-y divide-stone-100 flex-1">
            <div className="pb-5"><p className="label uppercase tracking-wider">Busiest hour</p><p className="text-2xl font-bold text-black tnum mt-2">{busiest ? `${String(busiest.hour).padStart(2, "0")}:00` : "—"} <span className="text-sm font-normal muted">IST</span></p><p className="text-xs muted mt-1">{busiest ? `${nf(busiest.calls)} calls` : "No calls yet"}</p></div>
            <div className="py-5"><p className="label uppercase tracking-wider">Connected</p><p className="text-2xl font-bold text-black tnum mt-2">{pct(t.connected, t.calls)}%</p><p className="text-xs muted mt-1">{nf(t.connected)} of {nf(t.calls)} inbound calls</p></div>
            <div className="pt-5"><p className="label uppercase tracking-wider">Most frequent caller</p><p className="text-2xl font-bold text-black tnum mt-2">{t.most_calls ? nf(t.most_calls) : "—"} <span className="text-sm font-normal muted">calls</span></p><p className="text-xs muted mt-1">From one person in this period</p></div>
          </div>
        </div>
      </section>
    </> : null}
  </div>;
}
