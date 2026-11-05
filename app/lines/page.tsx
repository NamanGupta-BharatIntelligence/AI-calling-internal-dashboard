"use client";
import { useEffect, useState } from "react";
import { lapi } from "@/lib/campaigns";
import { nf } from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function LinesPage() {
  const [rows, setRows] = useState<any[] | null>(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ label: "", connection_id: "", caller_number: "" });
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    lapi().then((j) => { setRows(j.lines || []); setError(""); }).catch((e) => setError(e.message));
  }, [tick]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError("");
    try { await fn(); setTick((t) => t + 1); } catch (e: any) { setError([e.message, ...(e.details || [])].join(" · ")); }
    setBusy(false);
  };
  const add = () => run(async () => { await lapi("", { method: "POST", json: form }); setForm({ label: "", connection_id: "", caller_number: "" }); });
  const toggle = (l: any) => run(() => lapi(`/${l.id}`, { method: "PATCH", json: { active: !l.active } }));
  const ready = form.label.trim() && form.connection_id.trim() && form.caller_number.trim();
  const rate = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "-");

  return (
    <div className="space-y-6">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div><h1 className="text-xl font-semibold tracking-tight">Phone lines</h1><p className="text-sm muted mt-1">Each line is a Sarvam telephony connection plus the number calls come from. Pick one when launching a campaign; results below are per line.</p></div>
        <button className="btn btn-ghost" onClick={() => setTick((t) => t + 1)}>↻ Refresh</button>
      </section>

      <section className="panel p-4 space-y-3">
        <p className="label">Add a line</p>
        <div className="grid md:grid-cols-4 gap-3 items-end">
          <label><span className="label block mb-1">Label</span><input className="field w-full" placeholder="Airtel Delhi" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} /></label>
          <label><span className="label block mb-1">Connection ID (from Sarvam)</span><input className="field w-full mono" value={form.connection_id} onChange={(e) => setForm({ ...form, connection_id: e.target.value })} /></label>
          <label><span className="label block mb-1">Caller number</span><input className="field w-full mono" placeholder="+918065356505" value={form.caller_number} onChange={(e) => setForm({ ...form, caller_number: e.target.value })} /></label>
          <button className="btn btn-primary" disabled={!ready || busy} onClick={add}>Add line</button>
        </div>
      </section>

      {error && <p className="text-sm text-rose-700">{error}</p>}

      <section className="panel overflow-hidden">
        <div className="overflow-x-auto"><table className="tbl w-full text-left min-w-[860px]">
          <thead><tr><th>Line</th><th>Caller number</th><th className="num">Campaigns</th><th className="num">Calls</th><th className="num">Connected</th><th className="num">Busy</th><th className="num">No answer</th><th className="num">Failed</th><th /></tr></thead>
          <tbody>
            {(rows || []).map((l) => (
              <tr key={l.id} className={l.active ? "" : "opacity-60"}>
                <td><div className="font-semibold text-sm">{l.label}{!l.active && <span className="chip bg-stone-100 text-stone-600 ml-2">disabled</span>}</div><div className="text-[11px] muted mono">{l.connection_id}</div></td>
                <td className="mono text-xs">{l.caller_number}</td>
                <td className="num text-xs">{nf(l.stats.campaigns)}</td>
                <td className="num text-xs">{nf(l.stats.calls)}</td>
                <td className="num text-xs">{nf(l.stats.connected)} <span className="muted">({rate(l.stats.connected, l.stats.calls)})</span></td>
                <td className="num text-xs">{nf(l.stats.busy)}</td>
                <td className="num text-xs">{nf(l.stats.no_answer)}</td>
                <td className="num text-xs">{nf(l.stats.failed)}</td>
                <td><button className="text-teal-700 text-xs font-semibold" disabled={busy} onClick={() => toggle(l)}>{l.active ? "Disable" : "Enable"}</button></td>
              </tr>))}
          </tbody></table></div>
        {(!rows || !rows.length) && <div className="p-12 text-center text-sm muted">{!rows ? "Loading lines…" : "No lines yet. Add the first one above."}</div>}
      </section>
    </div>
  );
}
