"use client";

import { useCallback, useEffect, useState } from "react";
import ProfileDrawer from "@/components/ProfileDrawer";
import type { api } from "@/lib/api";
import { dur, nf } from "@/lib/format";
import { inboundApi, type InboundList, type InboundTag } from "@/lib/inbound";
import { SEGMENTS } from "@/lib/segments";

// Role filtering is paused with the worker/contractor/unknown status display.
type Filters = { search: string; tag_id: string; segment: string; callback: string; start: string; end: string };
const EMPTY: Filters = { search: "", tag_id: "", segment: "all", callback: "all", start: "", end: "" };
const PAGE_SIZE = 20;
const ist = (v: string | null) => v ? new Date(v).toLocaleString("en-IN", {
  timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
}) : "—";
const csvCell = (value: unknown) => {
  let s = String(value ?? "");
  if (/^[=+@-]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export default function PeoplePage() {
  const [draft, setDraft] = useState<Filters>(EMPTY);
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<InboundList | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [tick, setTick] = useState(0);
  const [tags, setTags] = useState<InboundTag[]>([]);
  const closeDrawer = useCallback(() => setSelected(null), []);

  useEffect(() => {
    let active = true;
    inboundApi<InboundList>({ action: "people", filters, pagination: { page, limit: PAGE_SIZE } })
      .then((j) => { if (active) { setData(j); setError(""); setLoading(false); } })
      .catch((e) => { if (active) { setError(e.message); setLoading(false); } });
    return () => { active = false; };
  }, [filters, page, tick]);
  useEffect(() => {
    let active = true;
    inboundApi<{ tags: InboundTag[] }>({ action: "tags" })
      .then((result) => { if (active) setTags(result.tags || []); })
      .catch((e) => { if (active) setError(e instanceof Error ? e.message : "Could not load tags"); });
    return () => { active = false; };
  }, [tick]);
  const request = useCallback((payload: Record<string, unknown>) => inboundApi({ ...payload, filters: { start: filters.start, end: filters.end } }) as ReturnType<typeof api>, [filters.start, filters.end]);
  const apply = (next = draft) => {
    if (next.start && next.end && next.end < next.start) { setError("End date must be on or after start date."); return; }
    setLoading(true); setPage(1); setFilters({ ...next });
  };
  const pick = (key: "tag_id" | "segment" | "callback") => (e: React.ChangeEvent<HTMLSelectElement>) => {
    const next = { ...draft, [key]: e.target.value }; setDraft(next); apply(next);
  };
  const exportCsv = async () => {
    setExporting(true);
    try {
      // Role status is kept in the backend but hidden from this view and its export for now.
      const rows: unknown[][] = [["phone_number", "name", "tags", "call_outcome", "calls", "connected", "callbacks", "total_call_minutes", "longest_call_seconds", "last_call_at", "last_experiment"]];
      let n = 1;
      while (true) {
        const j = await inboundApi<InboundList>({ action: "people", filters, pagination: { page: n, limit: 100 } });
        for (const p of j.data) rows.push([p.phone_number, p.name, (p.tags || []).map((t) => t.name).join("; "), SEGMENTS[p.segment]?.label || p.segment, p.calls, p.connected, p.callbacks, (Number(p.talk_seconds) / 60).toFixed(1), p.best_duration, p.last_call_at, p.last_experiment]);
        if (!j.pagination.has_next_page) break;
        n++;
      }
      const blob = new Blob(["\ufeff" + rows.map((row) => row.map(csvCell).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = "inbound_people.csv"; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { setError(e instanceof Error ? e.message : "Export failed"); }
    setExporting(false);
  };
  const pg = data?.pagination;
  const rows = loading ? [] : data?.data || [];
  const totalPages = Math.max(1, pg?.total_pages || 1);

  return <div className="space-y-6">
    <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
      <div><h1 className="text-xl font-semibold tracking-tight">People</h1><p className="text-sm muted mt-1">Find callers, review their inbound calls, and export the list.</p></div>
      <p className="text-xs muted">{nf(pg?.total_records || 0)} people · all agent versions</p>
    </section>

    <section className="panel p-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-[minmax(180px,2fr)_minmax(140px,1.3fr)_minmax(165px,1.6fr)_minmax(120px,1.1fr)_minmax(130px,1.1fr)_minmax(130px,1.1fr)_auto] gap-3 items-end">
        <label className="min-w-0"><span className="label block mb-1">Search</span><input className="field w-full text-sm" placeholder="Name or phone number" value={draft.search} onChange={(e) => setDraft({ ...draft, search: e.target.value })} onKeyDown={(e) => e.key === "Enter" && apply()} /></label>
        {/* Type filter is hidden while role status is not shown. Backend filtering stays available. */}
        <label className="min-w-0"><span className="label block mb-1">Tag</span><select className="field w-full text-sm" value={draft.tag_id} onChange={pick("tag_id")}><option value="">All tags</option>{tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}</select></label>
        <label className="min-w-0"><span className="label block mb-1">Best call so far</span><select className="field w-full text-sm" value={draft.segment} onChange={pick("segment")}><option value="all">Any</option>{Object.entries(SEGMENTS).filter(([key]) => key !== "not_called").map(([key, segment]) => <option key={key} value={key}>{segment.label}</option>)}</select></label>
        <label className="min-w-0"><span className="label block mb-1">Callbacks</span><select className="field w-full text-sm" value={draft.callback} onChange={pick("callback")}><option value="all">Any</option><option value="called_back">Called back</option><option value="never">Never</option></select></label>
        <label className="min-w-0"><span className="label block mb-1">From · IST</span><input type="date" className="field w-full text-sm" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} /></label>
        <label className="min-w-0"><span className="label block mb-1">To · IST</span><input type="date" className="field w-full text-sm" value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} /></label>
        <div><button className="btn btn-primary w-full" onClick={() => apply()}>Apply</button></div>
      </div>
      {(draft.search || draft.tag_id || draft.segment !== "all" || draft.callback !== "all" || draft.start || draft.end) && <button className="text-xs font-semibold text-teal-700 hover:underline mt-3" onClick={() => { setDraft(EMPTY); apply(EMPTY); }}>Reset filters</button>}
    </section>

    <section className="panel overflow-hidden">
      <div className="p-4 sm:px-5 border-b border-stone-100 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-bold text-sm">Results</h2><p className="text-xs muted mt-1">{loading ? "Loading people…" : `${nf(pg?.total_records || 0)} matching people`}</p></div>
        <div className="flex gap-2"><button className="btn btn-ghost" disabled={exporting} onClick={exportCsv}>{exporting ? "Exporting…" : "⇩ Export CSV"}</button><button className="btn btn-ghost" onClick={() => { setLoading(true); setTick((t) => t + 1); }}>↻ Refresh</button></div>
      </div>
      {error && <div className="px-6 py-3 text-sm text-rose-700 bg-rose-50 border-b border-rose-100">{error}</div>}
      <div className="overflow-x-auto"><table className="tbl w-full text-left min-w-[860px]"><thead><tr><th>Person</th><th>Best call</th><th className="num">Calls</th><th className="num">Time on calls</th><th>Last call</th><th /></tr></thead><tbody>
        {rows.map((p) => { const segment = SEGMENTS[p.segment] || SEGMENTS.not_called; return <tr key={p.profile_id} className="row-link" onClick={() => setSelected(p.profile_id)}>
          <td className="!py-4"><div className="font-semibold text-sm">{p.name || "Name not provided"}</div>{/* Role badge hidden for now; p.role remains in the API response. */}<div className="text-[11px] muted mono mt-1">{p.phone_number || "No phone"}</div>{p.tags?.length > 0 && <div className="flex flex-wrap gap-1 mt-2">{p.tags.map((t) => <span key={t.id} className="chip bg-teal-50 text-teal-800">{t.name}</span>)}</div>}</td>
          <td className="!py-4"><span className={`chip ${segment.cls}`}>{segment.label}</span>{p.callbacks > 0 && <div className="text-[11px] text-sky-700 mt-1.5">Called back {nf(p.callbacks)} {p.callbacks === 1 ? "time" : "times"}</div>}</td>
          <td className="num !py-4"><div className="font-semibold text-sm">{nf(p.calls)}</div><div className="text-[11px] muted">{nf(p.connected)} connected</div></td>
          <td className="num !py-4"><div className="font-semibold text-sm">{(Number(p.talk_seconds) / 60).toFixed(1)} min</div><div className="text-[11px] muted">best {dur(p.best_duration)}</div></td>
          <td className="text-xs !py-4"><div>{ist(p.last_call_at)}</div><div className="text-[11px] muted mt-1">{p.last_experiment || ""}</div></td>
          <td className="text-teal-700 text-xs font-semibold !py-4">View →</td>
        </tr>; })}
      </tbody></table></div>
      {(loading || !rows.length) && <div className="p-12 text-center text-sm muted">{loading ? "Loading people…" : "No people match these filters."}</div>}
      <div className="px-5 sm:px-6 py-4 border-t border-stone-100 flex items-center justify-between"><span className="text-xs muted">Page {page} of {totalPages}</span><div className="flex gap-2"><button className="btn btn-ghost" disabled={page <= 1} onClick={() => { setLoading(true); setPage(page - 1); }}>Previous</button><button className="btn btn-ghost" disabled={page >= totalPages} onClick={() => { setLoading(true); setPage(page + 1); }}>Next</button></div></div>
    </section>
    <ProfileDrawer id={selected} onClose={closeDrawer} request={request} tagsEnabled onTagsChange={() => setTick((t) => t + 1)} />
  </div>;
}
