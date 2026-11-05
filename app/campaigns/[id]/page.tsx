"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { capi, STATE_CHIP, stateOf } from "@/lib/campaigns";
import { dateTime, nf, pct } from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any */
function CampaignDetail() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(() => capi(`/${id}`).then((j) => { setD(j); setError(""); }).catch((e) => setError(e.message)), [id]);
  useEffect(() => { load(); }, [load]);

  const act = async (action: "pause" | "resume" | "cancel") => {
    if (action === "cancel" && !confirm("Cancel this campaign? Dialling stops for good and it cannot be resumed.")) return;
    setBusy(action); setError("");
    try { await capi(`/${id}/status`, { method: "PUT", json: { action } }); await load(); } catch (e: any) { setError(e.message); }
    setBusy("");
  };

  const c = d?.campaign, live = d?.sarvam, st = c ? stateOf({ status: c.status, sarvam_status: live?.status || c.sarvam_status }) : "";
  const cohorts: any[] = Array.isArray(d?.cohorts) ? d.cohorts : d?.cohorts?.items || d?.cohorts?.cohorts || [];
  const launched = c?.status === "launched";
  const open = !["ended", "cancelled"].includes(st);

  return (
    <div className="space-y-6">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <Link href="/campaigns" className="text-xs muted hover:text-[var(--ink)]">← Campaigns</Link>
          <h1 className="text-xl font-semibold tracking-tight mt-1">{c?.name || "Campaign"} {c && <span className={`chip ml-2 align-middle ${STATE_CHIP[st] || STATE_CHIP.draft}`}>{st}</span>}</h1>
          <p className="text-sm muted mt-1">{c?.experiment_id ? `Experiment ${c.experiment_id}` : "Not launched yet"}{c?.line_label ? ` · Line ${c.line_label} (${c.line_caller_number})` : c?.sarvam_campaign_id ? " · Line: default (before lines)" : ""}</p>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-ghost" onClick={load}>↻ Refresh</button>
          {launched && open && st !== "paused" && <button className="btn btn-ghost" disabled={!!busy} onClick={() => act("pause")}>{busy === "pause" ? "Pausing…" : "Pause"}</button>}
          {launched && st === "paused" && <button className="btn btn-primary" disabled={!!busy} onClick={() => act("resume")}>{busy === "resume" ? "Resuming…" : "Resume"}</button>}
          {launched && open && <button className="btn btn-ghost text-rose-700" disabled={!!busy} onClick={() => act("cancel")}>Cancel campaign</button>}
          {c && ["draft", "failed", "launching"].includes(c.status) && <Link className="btn btn-primary" href={`/campaigns/new?draft=${id}`}>{c.status === "draft" ? "Set up & launch" : "Retry launch"}</Link>}
        </div>
      </section>

      {error && <p className="text-sm text-rose-700">{error}</p>}
      {c?.last_error && <p className="text-sm text-rose-700 panel p-3">Last launch error: {c.last_error}</p>}
      {!d && !error && <div className="p-12 text-center text-sm muted">Loading…</div>}

      {d && (<>
        <div className="stats cols-6">
          <div><p className="label">Contacts</p><p className="text-2xl font-semibold tnum mt-1">{nf(d.contacts?.contacts)}</p></div>
          <div><p className="label">Sent to Sarvam</p><p className="text-2xl font-semibold tnum mt-1">{nf(d.contacts?.sent)}</p></div>
          <div><p className="label">Calls logged</p><p className="text-2xl font-semibold tnum mt-1">{nf(d.calls)}</p></div>
          <div><p className="label">Contacts who called back</p><p className="text-2xl font-semibold tnum mt-1">{nf(d.callbacks?.contacts_called_back)}</p><p className="text-[11.5px] muted mt-1">{pct(d.callbacks?.contacts_called_back || 0, d.contacts?.contacts || 0)}% of contacts</p></div>
          <div><p className="label">Callback calls</p><p className="text-2xl font-semibold tnum mt-1">{nf(d.callbacks?.callback_calls)}</p><p className="text-[11.5px] muted mt-1">inbound calls answering this campaign</p></div>
          <div><p className="label">Created</p><p className="text-sm font-semibold mt-2">{dateTime(c.created_at)}</p></div>
        </div>

        <section className="panel p-4 sm:p-5">
          <h2 className="font-bold text-sm mb-3">Details</h2>
          <div className="detail-row">
            {[["Agent id", c.app_id], ["Agent version", c.app_version], ["Role", c.role], ["Sarvam campaign", c.sarvam_campaign_id], ["Launched", c.launched_at ? dateTime(c.launched_at) : null],
              ["Window", live?.start_timestamp ? `${dateTime(live.start_timestamp)} → ${dateTime(live.end_timestamp)}` : null], ["Dial rate", live?.app_config?.attempts_per_second ? `${live.app_config.attempts_per_second}/s` : null],
              ["Variables", Object.entries(c.variable_map || {}).map(([k, v]) => `${k} ← ${v}`).join(", ") || null]]
              .map(([k, v]) => <div key={String(k)} className="detail-cell"><p className="label">{k}</p><p className="text-sm mt-1 break-words">{v === null || v === undefined || v === "" ? "—" : String(v)}</p></div>)}
          </div>
          {d.sarvam_error && <p className="text-xs text-rose-700 mt-3">Could not read live status from Sarvam: {typeof d.sarvam_error.detail === "string" ? d.sarvam_error.detail : JSON.stringify(d.sarvam_error.detail)}</p>}
        </section>

        {!!cohorts.length && (
          <section className="panel overflow-hidden">
            <div className="p-4 sm:px-5 border-b border-stone-100"><h2 className="font-bold text-sm">Contact batches on Sarvam</h2><p className="text-xs muted mt-1">Sarvam checks each batch after upload. Rejected rows are listed in the Sarvam dashboard.</p></div>
            <table className="tbl w-full text-left">
              <thead><tr><th>Batch</th><th>Status</th><th className="num">Total</th><th className="num">Valid</th><th className="num">Rejected</th></tr></thead>
              <tbody>{cohorts.map((h) => <tr key={h.cohort_id}><td className="text-sm">{h.name}</td><td><span className={`chip ${h.status === "failed" ? "bg-rose-50 text-rose-700" : h.status === "completed" ? "bg-emerald-50 text-emerald-800" : "bg-sky-50 text-sky-700"}`}>{h.status}</span></td><td className="num">{nf(h.result?.total_records)}</td><td className="num">{nf(h.result?.valid_records)}</td><td className="num">{nf(h.result?.rejected_records)}</td></tr>)}</tbody>
            </table>
          </section>
        )}
      </>)}
    </div>
  );
}

export default function CampaignDetailPage() { return <Suspense fallback={null}><CampaignDetail /></Suspense>; }
