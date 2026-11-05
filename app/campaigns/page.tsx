"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { capi, STATE_CHIP, stateOf } from "@/lib/campaigns";
import { dateTime, nf } from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function CampaignsPage() {
  const [rows, setRows] = useState<any[] | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    capi("").then((j) => { setRows(j.campaigns || []); setError(""); }).catch((e) => setError(e.message));
  }, [tick]);

  return (
    <div className="space-y-6">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div><h1 className="text-xl font-semibold tracking-tight">Campaigns</h1><p className="text-sm muted mt-1">Upload a contact list, pick an agent version and run it as a Sarvam outbound campaign.</p></div>
        <div className="flex gap-2"><button className="btn btn-ghost" onClick={() => setTick((t) => t + 1)}>↻ Refresh</button><Link href="/campaigns/new" className="btn btn-primary">+ New campaign</Link></div>
      </section>

      <section className="panel overflow-hidden">
        <div className="overflow-x-auto"><table className="tbl w-full text-left min-w-[760px]">
          <thead><tr><th>Campaign</th><th>Status</th><th>Agent</th><th>Line</th><th className="num">Contacts sent</th><th>Created</th><th /></tr></thead>
          <tbody>
            {(rows || []).map((c) => { const st = stateOf(c);
              return (
                <tr key={c.id}>
                  <td><div className="font-semibold text-sm">{c.name}</div><div className="text-[11px] muted">{c.experiment_id || "no experiment yet"}</div></td>
                  <td><span className={`chip ${STATE_CHIP[st] || STATE_CHIP.draft}`}>{st}</span></td>
                  <td className="text-xs">{c.app_id ? <><div className="mono">{c.app_id}</div><div className="muted">version {c.app_version}</div></> : <span className="muted">not chosen</span>}</td>
                  <td className="text-xs">{c.line_label ? <><div>{c.line_label}</div><div className="muted mono">{c.line_caller_number}</div></> : <span className="muted">{c.sarvam_campaign_id ? "default (before lines)" : "not chosen"}</span>}</td>
                  <td className="num text-xs">{nf(c.sent)} / {nf(c.contacts)}</td>
                  <td className="text-xs">{dateTime(c.created_at)}</td>
                  <td><Link className="text-teal-700 text-xs font-semibold" href={`/campaigns/${c.id}`}>Open →</Link></td>
                </tr>); })}
          </tbody></table></div>
        {(!rows || error || !rows.length) && <div className={`p-12 text-center text-sm ${error ? "text-rose-600" : "muted"}`}>{error || (!rows ? "Loading campaigns…" : "No campaigns yet. Start with New campaign.")}</div>}
      </section>
    </div>
  );
}
