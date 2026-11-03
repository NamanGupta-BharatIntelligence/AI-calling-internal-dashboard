"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { dateTime, dur, nf } from "@/lib/format";
import { SEGMENTS } from "@/lib/segments";
import ProfileDrawer from "@/components/ProfileDrawer";

/* eslint-disable @typescript-eslint/no-explicit-any */
const PAGE_SIZE = 20;
type F = { role: string; segment: string; experiment: string; callback: string; q: string; start: string; end: string };

const toPayload = (f: F) => ({
  role: f.role, segment: f.segment, experiment: f.experiment, callback: f.callback, search_query: f.q.trim(),
  date_range: { start: f.start ? f.start + "T00:00:00" : null, end: f.end ? f.end + "T23:59:59" : null },
});

function People() {
  const sp = useSearchParams();
  const [f, setF] = useState<F>({ role: "all", segment: sp.get("segment") || "all", experiment: sp.get("experiment") || "all", callback: sp.get("callback") || "all", q: "", start: "", end: "" });
  const [applied, setApplied] = useState<F>(f);   // filters used for the query (search/date wait for Apply)
  const [page, setPage] = useState(1);
  const [experiments, setExperiments] = useState<any[]>([]);
  const [res, setRes] = useState<{ key: string; data?: any; error?: string } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const closeDrawer = useCallback(() => setOpenId(null), []);
  const [tick, setTick] = useState(0);

  useEffect(() => { api({ action: "experiments" }).then((j) => setExperiments(j.experiments || [])).catch(() => {}); }, []);
  const key = JSON.stringify([applied, page, tick]);
  useEffect(() => {
    api({ action: "list", filters: toPayload(applied), pagination: { page, limit: PAGE_SIZE } })
      .then((data) => setRes({ key, data })).catch((e) => setRes({ key, error: e.message }));
  }, [key, applied, page]);
  const loading = res?.key !== key, error = loading ? "" : res?.error || "";

  const apply = (next: F = f) => { setApplied(next); setPage(1); setTick((t) => t + 1); };
  const pick = (k: "role" | "segment" | "experiment" | "callback") => (e: React.ChangeEvent<HTMLSelectElement>) => { const n = { ...f, [k]: e.target.value }; setF(n); apply(n); };

  const d = loading ? null : res?.data;
  const rows: any[] = d?.data || [];
  const pg = d?.pagination, sm = d?.summary_metrics;
  const totalPages = pg?.total_pages || 1;

  const exportCsv = async () => {
    setExporting(true);
    try {
      const out: unknown[][] = [["phone_number", "name", "type", "call_outcome", "calls", "connected_calls", "callbacks", "best_call_seconds", "last_activity", "last_experiment", "language", "state"]];
      for (let n = 1; n <= 60; n++) {
        const j = await api({ action: "list", filters: toPayload(applied), pagination: { page: n, limit: 100 } });
        (j.data || []).forEach((p: any) => out.push([p.phone_number, p.name, p.role, SEGMENTS[p.segment]?.label || p.segment, p.calls, p.connected, p.callbacks ?? 0, p.best_duration ?? "", p.last_call_at || "", p.last_experiment || "", p.source_attributes?.language || p.attributes?.preferred_language || "", p.source_attributes?.state || ""]));
        if (!j.pagination.has_next_page) break;
      }
      const csv = out.map((r) => r.map((v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(",")).join("\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
      a.download = "wage_map_people_" + new Date().toISOString().slice(0, 10) + ".csv"; a.click(); URL.revokeObjectURL(a.href);
    } catch (e: any) { alert("Export failed: " + e.message); }
    setExporting(false);
  };

  const expOpts = experiments.map((e) => <option key={e.id} value={e.id}>{e.id} — {e.name}</option>);

  return (
    <div className="space-y-6">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div><h1 className="text-xl font-semibold tracking-tight">People</h1><p className="text-sm muted mt-1">Filter by how their calls went, then export the list for the calling team.</p></div>
        <div className="text-xs muted">{sm ? `${nf(sm.total_workers)} workers · ${nf(sm.total_contractors)} contractors · ${nf(sm.connected_calls)} connected calls · ${nf(sm.callback_calls)} callbacks` : ""}</div>
      </section>

      <section className="panel p-4">
        <div className="grid grid-cols-1 md:grid-cols-[repeat(14,minmax(0,1fr))] gap-3 items-end">
          <label className="md:col-span-3"><span className="label block mb-1">Search</span><input className="field w-full text-sm" placeholder="Name or phone number" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} onKeyDown={(e) => e.key === "Enter" && apply()} /></label>
          <label className="md:col-span-2"><span className="label block mb-1">Type</span><select className="field w-full text-sm" value={f.role} onChange={pick("role")}><option value="all">All</option><option value="worker">Workers</option><option value="contractor">Contractors</option></select></label>
          <label className="md:col-span-2"><span className="label block mb-1">Best call so far</span><select className="field w-full text-sm" value={f.segment} onChange={pick("segment")}><option value="all">Any</option>{Object.entries(SEGMENTS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}</select></label>
          <label className="md:col-span-2"><span className="label block mb-1">Experiment</span><select className="field w-full text-sm" value={f.experiment} onChange={pick("experiment")}><option value="all">Any</option>{expOpts}</select></label>
          <label className="md:col-span-2"><span className="label block mb-1">Callbacks</span><select className="field w-full text-sm" value={f.callback} onChange={pick("callback")}><option value="all">Any</option><option value="called_back">Called back</option><option value="never">Never called back</option></select></label>
          <label className="md:col-span-1"><span className="label block mb-1">From</span><input type="date" className="field w-full text-sm" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></label>
          <label className="md:col-span-1"><span className="label block mb-1">To</span><input type="date" className="field w-full text-sm" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></label>
          <div className="md:col-span-1 flex gap-2"><button className="btn btn-primary w-full" onClick={() => apply()}>Apply</button></div>
        </div>
      </section>

      <section className="panel overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-stone-100 flex items-center justify-between gap-3">
          <div><h2 className="font-bold text-sm">Results</h2><p className="text-xs muted mt-1">{error ? "Could not load people" : pg ? `${nf(pg.total_records)} matching people` : "Loading…"}</p></div>
          <div className="flex gap-2"><button className="btn btn-ghost" disabled={exporting} onClick={exportCsv}>{exporting ? "Exporting…" : "⇩ Export CSV"}</button><button className="btn btn-ghost" onClick={() => setTick((t) => t + 1)}>↻ Refresh</button></div>
        </div>
        <div className="overflow-x-auto"><table className="tbl w-full text-left min-w-[920px]">
          <thead><tr><th className="">Person</th><th className="">Phone</th><th className="">Type</th><th className="">Best call so far</th><th className="num">Calls</th><th className="num">Callbacks</th><th className="num">Best call</th><th className="">Last activity</th><th className="" /></tr></thead>
          <tbody>
            {!loading && rows.map((p) => { const s = SEGMENTS[p.segment] || SEGMENTS.not_called;
              return (
                <tr key={p.profile_id} className="row-link" onClick={() => setOpenId(p.profile_id)}>
                  <td className=""><div className="font-semibold text-sm">{p.name || "Name not provided"}</div><div className="text-[11px] muted">{(p.last_call_summary || "").slice(0, 80)}</div></td>
                  <td className="mono">{p.phone_number || "—"}</td>
                  <td className=""><span className={`chip ${p.role === "worker" ? "bg-emerald-50 text-emerald-800" : p.role === "contractor" ? "bg-stone-100 text-stone-700" : "bg-stone-100 text-stone-600"}`}>{p.role || "unknown"}</span></td>
                  <td className=""><span className={`chip ${s.cls}`}>{s.label}</span></td>
                  <td className="num text-xs">{nf(p.connected)} / {nf(p.calls)}</td>
                  <td className="num text-xs">{p.callbacks ? <span className="chip bg-sky-50 text-sky-700">{nf(p.callbacks)}</span> : "—"}</td>
                  <td className="num text-xs">{dur(p.best_duration)}</td>
                  <td className="text-xs"><div>{dateTime(p.last_call_at || p.created_at)}</div><div className="text-[11px] muted">{p.last_experiment || ""}</div></td>
                  <td className="text-teal-700 text-xs font-semibold">View →</td>
                </tr>); })}
          </tbody></table></div>
        {(loading || error || !rows.length) && <div className={`p-12 text-center text-sm ${error ? "text-rose-600" : "muted"}`}>{loading ? "Loading people…" : error || "No people match these filters."}</div>}
        <div className="p-4 border-t border-stone-100 flex items-center justify-between">
          <span className="text-xs muted">Page {page} of {totalPages}</span>
          <div className="flex gap-2"><button className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><button className="btn btn-ghost" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</button></div>
        </div>
      </section>
      <ProfileDrawer id={openId} onClose={closeDrawer} />
    </div>
  );
}

export default function PeoplePage() { return <Suspense fallback={null}><People /></Suspense>; }
