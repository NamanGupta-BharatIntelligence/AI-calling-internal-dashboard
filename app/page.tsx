"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ChartConfiguration } from "chart.js";
import ChartCanvas from "@/components/ChartCanvas";
import CallExplorer from "@/components/CallExplorer";
import Pagination from "@/components/Pagination";
import ProfileDrawer from "@/components/ProfileDrawer";
import { dur, nf, pct } from "@/lib/format";
import { inboundApi, type InboundLeaderboard, type InboundOverview, type InboundPerson } from "@/lib/inbound";

type Ranking = "calls" | "minutes" | "longest" | "recent";
const RANKINGS: { key: Ranking; label: string; column: string }[] = [
  { key: "calls", label: "Most calls", column: "Inbound calls" },
  { key: "minutes", label: "Most minutes", column: "Time on calls" },
  { key: "longest", label: "Longest call", column: "Longest call" },
  { key: "recent", label: "Recently active", column: "Last inbound call" },
];
const ist = (v: string | null) => v ? new Date(v).toLocaleString("en-IN", {
  timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
}) : "—";
const minutes = (seconds: number) => (Number(seconds) / 60).toFixed(1);
const score = (p: InboundPerson, metric: Ranking) => metric === "calls" ? nf(p.calls) : metric === "minutes" ? `${minutes(p.talk_seconds)} min` : metric === "longest" ? dur(p.best_duration) : ist(p.last_call_at);
const context = (p: InboundPerson, metric: Ranking) => metric === "calls" ? `${minutes(p.talk_seconds)} min on calls` : metric === "minutes" ? `${nf(p.calls)} calls` : metric === "longest" ? `${minutes(p.talk_seconds)} min total` : `${nf(p.calls)} calls`;
const measure = (p: InboundPerson, metric: Ranking) => metric === "calls" ? p.calls : metric === "minutes" ? Number(p.talk_seconds) : metric === "longest" ? Number(p.best_duration || 0) : 0;

export default function InsightsPage() {
  const [view, setView] = useState<"inbound" | "outbound" | "trends">("inbound");
  return <div className="insights-content space-y-5">
    <nav className="flex gap-5 border-b border-stone-200" aria-label="Insights views">
      {([["inbound", "Inbound"], ["outbound", "Outbound"], ["trends", "Inbound trends"]] as const).map(([key, label]) =>
        <button type="button" key={key} onClick={() => setView(key)} aria-pressed={key === view} className={`border-b-2 px-2 pb-3 text-sm font-semibold ${key === view ? "border-teal-700 text-teal-800" : "border-transparent muted"}`}>{label}</button>)}
    </nav>
    {view === "trends" ? <InboundTrends /> : <CallExplorer key={view} direction={view} />}
  </div>;
}

function InboundTrends() {
  const [draft, setDraft] = useState({ start: "", end: "" });
  const [range, setRange] = useState({ start: "", end: "" });
  const [data, setData] = useState<InboundOverview | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [ranking, setRanking] = useState<Ranking>("calls");
  const [leaderPage, setLeaderPage] = useState(1);
  const [leaderPageSize, setLeaderPageSize] = useState(20);
  const [leaderData, setLeaderData] = useState<InboundLeaderboard | null>(null);
  const [leaderLoading, setLeaderLoading] = useState(true);
  const [leaderError, setLeaderError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const closeDrawer = useCallback(() => setSelected(null), []);

  useEffect(() => {
    let active = true;
    inboundApi<InboundOverview>({ action: "overview", filters: range })
      .then((j) => { if (active) { setData(j); setError(""); setLoading(false); } })
      .catch((e) => { if (active) { setError(e.message); setLoading(false); } });
    return () => { active = false; };
  }, [range]);
  useEffect(() => {
    let active = true;
    inboundApi<InboundLeaderboard>({ action: "leaderboard", ranking, filters: range, pagination: { page: leaderPage, limit: leaderPageSize } })
      .then((j) => { if (active) { setLeaderData(j); setLeaderError(""); setLeaderLoading(false); } })
      .catch((e) => { if (active) { setLeaderError(e instanceof Error ? e.message : "Could not load callers"); setLeaderLoading(false); } });
    return () => { active = false; };
  }, [range, ranking, leaderPage, leaderPageSize]);
  const request = useCallback((payload: Record<string, unknown>) => inboundApi({ ...payload, filters: range }), [range]);
  const chart = useMemo(() => {
    if (!data) return null;
    const daily: ChartConfiguration = {
      type: "bar",
      data: { labels: data.by_day.map((d) => d.day.slice(5)), datasets: [
        { label: "Calls", data: data.by_day.map((d) => d.calls), backgroundColor: "#d6d3d1" },
        { label: "Connected", data: data.by_day.map((d) => d.connected), backgroundColor: "#0f766e" },
      ] },
      options: {
        maintainAspectRatio: false,
        plugins: { legend: { position: "bottom", labels: { color: "#000" } } },
        scales: { x: { grid: { display: false }, ticks: { color: "#000" } }, y: { beginAtZero: true, ticks: { color: "#000" } } },
      },
    };
    return daily;
  }, [data]);
  const apply = () => {
    if (draft.start && draft.end && draft.end < draft.start) { setError("End date must be on or after start date."); return; }
    setLoading(true); setLeaderLoading(true); setLeaderPage(1); setRange({ ...draft });
  };
  const t = data?.totals;
  const busiest = data?.by_hour.length ? [...data.by_hour].sort((a, b) => b.calls - a.calls)[0] : null;
  const leaders = leaderLoading ? [] : leaderData?.data || [];
  const maxScore = Math.max(1, ...leaders.map((p) => measure(p, ranking)));
  const activeRanking = RANKINGS.find((r) => r.key === ranking)!;

  return <div className="space-y-8">
    <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
      <div className="max-w-2xl">
        <p className="label text-teal-700 uppercase tracking-[0.14em]">Inbound agent · all versions</p>
        <h1 className="text-2xl font-semibold tracking-tight mt-2">Inbound trends</h1>
      </div>
      <div className="flex flex-wrap items-end gap-2 text-xs muted">
        <label>From<input type="date" className="field block mt-1 min-w-36" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} /></label>
        <label>To<input type="date" className="field block mt-1 min-w-36" value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} /></label>
        <button className="btn btn-primary" onClick={apply}>Apply</button>
        {(range.start || range.end) && <button className="btn btn-ghost" onClick={() => { setDraft({ start: "", end: "" }); setLoading(true); setLeaderLoading(true); setLeaderPage(1); setRange({ start: "", end: "" }); }}>All time</button>}
      </div>
    </section>

    {error && <div className="panel p-4 text-sm text-rose-700">{error}</div>}
    {loading ? <div className="panel p-12 text-center text-sm muted">Loading insights…</div> : data && t && chart ? <>
      <section className="relative overflow-hidden rounded-2xl border border-teal-100 bg-white p-7 sm:p-9">
        <div className="absolute right-0 top-0 h-full w-1/3 bg-gradient-to-l from-teal-50/80 to-transparent pointer-events-none" />
        <div className="relative">
          <div className="flex flex-wrap justify-between gap-6 items-start"><div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-700">Inbound activity</p>
            <div className="flex items-baseline gap-3 mt-3"><span className="text-5xl sm:text-6xl font-semibold tracking-tight tnum leading-none">{nf(t.calls)}</span><span className="text-lg text-stone-500">calls</span></div>
            <p className="text-sm text-stone-600 mt-4">From <span className="font-semibold text-stone-900">{nf(t.people)} people</span> across this agent&apos;s versions.</p>
          </div><div className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800">{range.start || range.end ? "Selected dates · IST" : "All time · IST"}</div></div>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="panel p-6"><p className="label uppercase tracking-wider">Repeat callers</p><div className="text-3xl font-semibold tnum mt-4">{nf(t.repeat_callers)}</div><p className="text-xs muted mt-2">{pct(t.repeat_callers, t.people)}% of people called again</p></div>
        <div className="panel p-6"><p className="label uppercase tracking-wider">Time on calls</p><div className="text-3xl font-semibold tnum mt-4">{minutes(t.talk_seconds)} <span className="text-base font-medium text-stone-500">min</span></div><p className="text-xs muted mt-2">Connected call duration, both sides</p></div>
        <div className="panel p-6"><p className="label uppercase tracking-wider">Average connected call</p><div className="text-3xl font-semibold tnum mt-4">{dur(t.connected ? Number(t.talk_seconds) / t.connected : null)}</div><p className="text-xs muted mt-2">Across {nf(t.connected)} connected calls</p></div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.8fr)_minmax(280px,1fr)] gap-4">
        <div className="panel p-6"><div className="mb-4"><h2 className="font-semibold text-base">Daily calls</h2></div><div className="[&_.chartbox]:h-72"><ChartCanvas config={chart} /></div></div>
        <div className="panel p-6 flex flex-col"><h2 className="font-semibold text-base">Calling patterns</h2>
          <div className="mt-6 divide-y divide-stone-100 flex-1">
            <div className="pb-5"><p className="label uppercase tracking-wider">Busiest hour</p><p className="text-2xl font-semibold tnum mt-2">{busiest ? `${String(busiest.hour).padStart(2, "0")}:00` : "—"} <span className="text-sm font-normal muted">IST</span></p><p className="text-xs muted mt-1">{busiest ? `${nf(busiest.calls)} calls` : "No calls yet"}</p></div>
            <div className="py-5"><p className="label uppercase tracking-wider">Connected</p><p className="text-2xl font-semibold tnum mt-2">{pct(t.connected, t.calls)}%</p><p className="text-xs muted mt-1">{nf(t.connected)} of {nf(t.calls)} inbound calls</p></div>
            <div className="pt-5"><p className="label uppercase tracking-wider">Most frequent caller</p><p className="text-2xl font-semibold tnum mt-2">{data.leaders.calls[0] ? nf(data.leaders.calls[0].calls) : "—"} <span className="text-sm font-normal muted">calls</span></p><p className="text-xs muted mt-1">From one person in this period</p></div>
          </div>
        </div>
      </section>

      <section className="panel overflow-hidden">
        <div className="px-6 pt-6"><h2 className="font-semibold text-base">Caller leaderboard</h2></div>
        <div className="flex gap-1 px-4 sm:px-6 mt-5 border-b border-stone-200 overflow-x-auto" role="tablist" aria-label="Caller rankings">
          {RANKINGS.map((r) => <button key={r.key} role="tab" aria-selected={ranking === r.key} onClick={() => { if (ranking !== r.key || leaderPage !== 1) setLeaderLoading(true); setRanking(r.key); setLeaderPage(1); }} className={`px-3 py-3 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${ranking === r.key ? "border-teal-700 text-teal-800" : "border-transparent text-stone-500 hover:text-stone-800"}`}>{r.label}</button>)}
        </div>
        <div className="overflow-x-auto"><table className="tbl w-full text-left min-w-[720px]"><thead><tr><th className="w-12">#</th><th>Person</th><th className="num">{activeRanking.column}</th><th>Also</th><th>Last call</th><th /></tr></thead><tbody>
          {leaders.map((p, i) => <tr key={p.profile_id} className="row-link" onClick={() => setSelected(p.profile_id)}>
            <td className="text-xs muted tnum">{String(i + 1 + (leaderPage - 1) * leaderPageSize).padStart(2, "0")}</td>
            <td><div className="font-semibold text-sm">{p.name || "Name not provided"}</div><div className="text-[11px] muted mono">{p.phone_number || "No phone"}</div></td>
            <td className="num min-w-36"><div className="font-semibold text-sm">{score(p, ranking)}</div>{ranking !== "recent" && <div className="bar mt-2"><i style={{ width: `${pct(measure(p, ranking), maxScore)}%` }} /></div>}</td>
            <td className="text-xs muted">{context(p, ranking)}</td><td className="text-xs">{ist(p.last_call_at)}</td><td className="text-teal-700 text-xs font-semibold">View →</td>
          </tr>)}</tbody></table></div>
        {(leaderLoading || !leaders.length) && <p className="p-10 text-center text-sm muted">{leaderLoading ? "Loading callers…" : "No calls in this period."}</p>}
        {leaderError && <p className="px-6 py-3 text-sm text-rose-700" role="alert">{leaderError}</p>}
        <div className="px-6 py-4 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center gap-4 sm:justify-between">
          <div className="flex items-center gap-2 text-xs muted"><label htmlFor="leader-page-size">Rows per page</label><select id="leader-page-size" className="field !py-1.5 !px-2" value={leaderPageSize} onChange={(e) => { setLeaderLoading(true); setLeaderPage(1); setLeaderPageSize(Number(e.target.value)); }}><option value={20}>20</option><option value={50}>50</option><option value={100}>100</option></select><span>{leaderLoading ? "Loading…" : `Showing ${leaders.length ? (leaderPage - 1) * leaderPageSize + 1 : 0}–${Math.min(leaderPage * leaderPageSize, leaderData?.pagination.total_records || 0)} of ${nf(leaderData?.pagination.total_records || 0)} callers`}</span></div>
          <Pagination page={leaderPage} totalPages={Math.max(1, leaderData?.pagination.total_pages || 1)} onChange={(page) => { if (leaderPage !== page) { setLeaderLoading(true); setLeaderPage(page); } }} />
        </div>
      </section>
    </> : null}
    <ProfileDrawer id={selected} onClose={closeDrawer} request={request} />
  </div>;
}
