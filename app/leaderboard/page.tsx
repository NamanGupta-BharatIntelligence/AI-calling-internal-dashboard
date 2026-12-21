"use client";

import { useCallback, useEffect, useState } from "react";
import Pagination from "@/components/Pagination";
import ProfileDrawer from "@/components/ProfileDrawer";
import { dur, nf, pct } from "@/lib/format";
import { inboundApi, type InboundLeaderboard, type InboundPerson } from "@/lib/inbound";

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
import DateRangeFilter, { type DateRange } from "@/components/DateRangeFilter";

export default function Leaderboard() {
  const [draft, setDraft] = useState<DateRange>({ start: "", end: "" });
  const [range, setRange] = useState(draft);
  const invalid = draft.start && draft.end && draft.end < draft.start;
  function apply(next: DateRange) {
    setLeaderPage(1);
    setLeaderLoading(true);
    setRange({ ...next });
  }
  const [ranking, setRanking] = useState<Ranking>("calls");
  const [leaderPage, setLeaderPage] = useState(1);
  const [leaderPageSize, setLeaderPageSize] = useState(20);
  const [leaderData, setLeaderData] = useState<InboundLeaderboard | null>(null);
  const [leaderLoading, setLeaderLoading] = useState(true);
  const [leaderError, setLeaderError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const closeDrawer = useCallback(() => setSelected(null), []);
  const request = useCallback((payload: Record<string, unknown>) => inboundApi({ ...payload, filters: range }), [range]);
  useEffect(() => {
    let active = true;
    inboundApi<InboundLeaderboard>({ action: "leaderboard", ranking, filters: range, pagination: { page: leaderPage, limit: leaderPageSize } })
      .then((j) => { if (active) { setLeaderData(j); setLeaderError(""); setLeaderLoading(false); } })
      .catch((e) => { if (active) { setLeaderData(null); setLeaderError(e instanceof Error ? e.message : "Could not load callers"); setLeaderLoading(false); } });
    return () => { active = false; };
  }, [range, ranking, leaderPage, leaderPageSize]);
  const leaders = leaderLoading ? [] : leaderData?.data || [];
  const maxScore = Math.max(1, ...leaders.map((p) => measure(p, ranking)));
  const activeRanking = RANKINGS.find((r) => r.key === ranking)!;

  return <div className="insights-content space-y-5">
    <form className="panel p-4 space-y-3" onSubmit={event => { event.preventDefault(); if (!invalid) apply(draft); }}>
      <DateRangeFilter value={draft} applied={range} error={invalid ? "End date must be on or after start date." : ""}
        onPreset={next => { setDraft(next); apply(next); }}
        onChange={(field, value) => setDraft(current => ({ ...current, [field]: value }))} />
      <button className="btn btn-primary" disabled={!!invalid}>Apply</button>
    </form>
      <section className="panel overflow-hidden">
        <div className="px-6 pt-6"><h1 className="font-semibold text-base">Caller leaderboard</h1></div>
        <div className="flex gap-1 px-4 sm:px-6 mt-5 border-b border-stone-200 overflow-x-auto" role="group" aria-label="Caller rankings">
          {RANKINGS.map((r) => <button key={r.key} aria-pressed={ranking === r.key} onClick={() => { if (ranking !== r.key || leaderPage !== 1) setLeaderLoading(true); setRanking(r.key); setLeaderPage(1); }} className={`px-3 py-3 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${ranking === r.key ? "border-teal-700 text-teal-800" : "border-transparent text-stone-500 hover:text-stone-800"}`}>{r.label}</button>)}
        </div>
        <div className="overflow-x-auto"><table className="tbl w-full text-left min-w-[720px]"><thead><tr><th className="w-12">#</th><th>Person</th><th className="num">{activeRanking.column}</th><th>Also</th><th>Last call</th><th /></tr></thead><tbody>
          {leaders.map((p, i) => <tr key={p.profile_id} className="row-link" onClick={() => setSelected(p.profile_id)}>
            <td className="text-xs muted tnum">{String(i + 1 + (leaderPage - 1) * leaderPageSize).padStart(2, "0")}</td>
            <td><div className="font-semibold text-sm">{p.name || "Name not provided"}</div><div className="text-[11px] muted mono">{p.phone_number || "No phone"}</div></td>
            <td className="num min-w-36"><div className="font-semibold text-sm">{score(p, ranking)}</div>{ranking !== "recent" && <div className="bar mt-2"><i style={{ width: `${pct(measure(p, ranking), maxScore)}%` }} /></div>}</td>
            <td className="text-xs muted">{context(p, ranking)}</td><td className="text-xs">{ist(p.last_call_at)}</td><td className="text-teal-700 text-xs font-semibold"><button type="button" aria-label={`View ${p.name || p.phone_number || "caller"}`}>View &rarr;</button></td>
          </tr>)}</tbody></table></div>
        {(leaderLoading || (!leaderError && !leaders.length)) && <p className="p-10 text-center text-sm muted">{leaderLoading ? "Loading callers…" : "No calls in this period."}</p>}
        {!leaderLoading && leaderError && <p className="px-6 py-3 text-sm text-rose-700" role="alert">{leaderError}</p>}
        <div className="px-6 py-4 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center gap-4 sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-xs muted"><label htmlFor="leader-page-size">Rows per page</label><select id="leader-page-size" className="field !py-1.5 !px-2" value={leaderPageSize} onChange={(e) => { setLeaderLoading(true); setLeaderPage(1); setLeaderPageSize(Number(e.target.value)); }}><option value={20}>20</option><option value={50}>50</option><option value={100}>100</option></select><span>{leaderLoading ? "Loading…" : `Showing ${leaders.length ? (leaderPage - 1) * leaderPageSize + 1 : 0}–${Math.min(leaderPage * leaderPageSize, leaderData?.pagination.total_records || 0)} of ${nf(leaderData?.pagination.total_records || 0)} callers`}</span></div>
          <Pagination page={leaderPage} totalPages={Math.max(1, leaderData?.pagination.total_pages || 1)} onChange={(page) => { if (leaderPage !== page) { setLeaderLoading(true); setLeaderPage(page); } }} />
        </div>
      </section>
    <ProfileDrawer id={selected} onClose={closeDrawer} request={request} />
  </div>;
}
