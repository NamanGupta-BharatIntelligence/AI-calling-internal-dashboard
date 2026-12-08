"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { ChartConfiguration } from "chart.js";
import { api } from "@/lib/api";
import Link from "next/link";
import { dur, hoursLabel, nf, pct, pretty } from "@/lib/format";
import { PALETTE, SEGMENTS } from "@/lib/segments";
import ChartCanvas from "@/components/ChartCanvas";
import Stats from "@/components/Stats";
import PromptModal from "@/components/PromptModal";
import OutcomePanels from "@/components/OutcomePanels";

/* eslint-disable @typescript-eslint/no-explicit-any */
const BarRow = ({ label, n, max }: { label: string; n: number; max: number }) => (
  <div><div className="flex justify-between"><span>{label}</span><span className="muted">{nf(n)}</span></div><div className="bar mt-1"><i style={{ width: `${pct(n, max)}%` }} /></div></div>
);
const HRow = ({ l, a, b }: { l: string; a: number; b: number }) => (
  <div><div className="flex justify-between"><span>{l}</span><span className="muted">{nf(a)} of {nf(b)}</span></div><div className="bar mt-1"><i style={{ width: `${pct(a, b)}%` }} /></div></div>
);
const RESULT: Record<string, string> = { connected: "Picked up", busy: "Busy", failed: "Failed", no_answer: "No answer", unknown: "Unknown" };
const ER: Record<string, string> = { USER_ENDS: "Caller hung up", AGENT_ENDS: "Agent ended", HOLD: "On hold", unknown: "Not recorded" };

export default function InsightsPage() {
  const router = useRouter();
  const [exp, setExp] = useState("all");
  const [experiments, setExperiments] = useState<any[]>([]);
  const [I, setI] = useState<any>(null);
  const [error, setError] = useState("");
  const [promptId, setPromptId] = useState<string | null>(null);
  const closePrompt = useCallback(() => setPromptId(null), []);

  useEffect(() => { api({ action: "experiments" }).then((j) => setExperiments(j.experiments || [])).catch(() => {}); }, []);
  useEffect(() => {
    api({ action: "insights", experiment: exp }).then((j) => setI(j.insights)).catch((e) => setError(e.message));
  }, [exp]);

  const charts = useMemo(() => {
    if (!I) return null;
    const hours = I.by_hour.filter((h: any) => h.attempts >= 20);
    const hour: ChartConfiguration = { type: "bar", data: { labels: hours.map((h: any) => String(h.hour).padStart(2, "0") + ":00"), datasets: [
      { type: "line", label: "Connect rate %", data: hours.map((h: any) => pct(h.connected, h.attempts)), borderColor: "#0f766e", backgroundColor: "#0f766e", yAxisID: "y1", tension: 0.25, pointRadius: 3 },
      { type: "bar", label: "Attempts", data: hours.map((h: any) => h.attempts), backgroundColor: "#d6d3d1", yAxisID: "y" }] as any },
      options: { maintainAspectRatio: false, plugins: { legend: { position: "bottom" } }, scales: { y: { beginAtZero: true, title: { display: true, text: "attempts" } }, y1: { position: "right", min: 0, max: 100, grid: { drawOnChartArea: false }, title: { display: true, text: "% connected" } } } } };

    const day: ChartConfiguration = { type: "bar", data: { labels: I.by_day.map((d: any) => new Date(d.day).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })), datasets: [
      { label: "Attempts", data: I.by_day.map((d: any) => d.attempts), backgroundColor: "#d6d3d1" },
      { label: "Connected", data: I.by_day.map((d: any) => d.connected), backgroundColor: "#0f766e" }] },
      options: { maintainAspectRatio: false, plugins: { legend: { position: "bottom" } }, scales: { y: { beginAtZero: true } } } };

    const end: ChartConfiguration = { type: "doughnut", data: { labels: I.end_reasons.map((e: any) => ER[e.reason] || e.reason), datasets: [{ data: I.end_reasons.map((e: any) => e.n), backgroundColor: PALETTE }] },
      options: { maintainAspectRatio: false, plugins: { legend: { position: "right" } } } };
    const gap: ChartConfiguration | null = I.callbacks ? { type: "bar", data: { labels: I.callbacks.by_gap.map((g: any) => g.label), datasets: [{ label: "Callbacks", data: I.callbacks.by_gap.map((g: any) => g.n), backgroundColor: "#0f766e" }] },
      options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } } : null;
    return { hour, day, end, gap };
  }, [I]);

  if (error) return <div className="panel p-8 text-center text-sm text-rose-600">{error}</div>;

  const header = (
    <section className="flex flex-col md:flex-row md:items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">How the calls are going</h1>
        <p className="text-sm muted mt-1">Attempts exclude duplicate rows. Times are India time. “Hung up” means a connected call under 10 seconds.</p>
      </div>
      <label className="text-xs muted">Experiment{" "}
        <select className="field text-sm ml-1" value={exp} onChange={(e) => { setI(null); setError(""); setExp(e.target.value); }}>
          <option value="all">All experiments</option>
          {experiments.map((e) => <option key={e.id} value={e.id}>{e.agent_name || e.id} — {e.name}</option>)}
        </select>
      </label>
    </section>
  );
  if (!I || !charts) return <div className="space-y-6">{header}<div className="panel p-8 text-center text-sm muted">Loading insights…</div></div>;

  const t = I.totals, p = I.profiles, connRate = pct(t.connected, t.attempts);
  const maxAtt = Math.max(1, ...I.by_experiment.map((e: any) => e.attempts));
  const agentNames: Record<string, string | null> = Object.fromEntries(experiments.map((x) => [x.id, x.agent_name]));

  const C = I.callbacks, ct = C?.totals;
  const missed = C ? C.by_origin_result.filter((r: any) => r.result !== "connected").reduce((a: number, r: any) => a + r.n, 0) : 0;
  const maxCalled = Math.max(1, ...(C?.by_experiment || []).map((e: any) => e.contacts_called));

  const bullets: string[] = [];
  bullets.push(`${connRate}% of ${nf(t.attempts)} attempts connected. ${nf(t.busy + t.failed + t.no_answer)} did not (${nf(t.busy)} busy, ${nf(t.failed)} failed, ${nf(t.no_answer)} no answer).`);
  const hrs = I.by_hour.filter((h: any) => h.attempts >= 100);
  if (hrs.length >= 2) {
    const s = [...hrs].sort((a: any, b: any) => pct(b.connected, b.attempts) - pct(a.connected, a.attempts)), b = s[0], w = s[s.length - 1];
    bullets.push(`Best hour to reach people: ${String(b.hour).padStart(2, "0")}:00 (${pct(b.connected, b.attempts)}% connected). Weakest: ${String(w.hour).padStart(2, "0")}:00 (${pct(w.connected, w.attempts)}%). Only hours with 100+ attempts are compared.`);
  }
  const seg: Record<string, number> = {}; I.segments.forEach((s: any) => (seg[s.segment] = (seg[s.segment] || 0) + s.n));
  if (seg.never_connected) bullets.push(`${nf(seg.never_connected)} people were dialed but never picked up, and ${nf(seg.hung_up || 0)} hung up within 30 seconds. These are the first groups to call back.`);

  const tot: Record<string, { w: number; c: number; u: number }> = {};
  I.segments.forEach((s: any) => { const o = (tot[s.segment] ||= { w: 0, c: 0, u: 0 }); o[s.role === "worker" ? "w" : s.role === "contractor" ? "c" : "u"] += s.n; });
  const order = ["never_connected", "hung_up", "short_call", "completed", "not_called", "connected_no_duration"];

  const langMap: Record<string, number> = {}; I.languages.forEach((l: any) => { const k = String(l.language).toLowerCase(); langMap[k] = (langMap[k] || 0) + l.n; });
  const langs = Object.entries(langMap).sort((a, b) => b[1] - a[1]), maxL = Math.max(1, ...langs.map((l) => l[1]));

  return (
    <div className="space-y-6">
      {header}
      <Stats cols={4} items={[
        { label: "Profiles", value: nf(p.total), sub: `${nf(p.workers)} workers · ${nf(p.contractors)} contractors` },
        { label: "Call attempts", value: nf(t.attempts), sub: `${nf(t.busy)} busy · ${nf(t.failed)} failed · ${nf(t.no_answer)} no answer` },
        { label: "Connected", value: connRate + "%", sub: `${nf(t.connected)} calls picked up` },
        { label: "Talk time", value: nf(t.talk_minutes) + " min", sub: `avg ${dur(t.avg_duration)} · median ${dur(t.median_duration)}` },
      ]} />

      <OutcomePanels exp={exp} />

      {C && ct && (
        <section className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-2">
            <div><h2 className="font-bold text-sm">Callbacks</h2><p className="text-xs muted mt-1">An inbound call is a callback when the same person was called outbound earlier. It is linked to their latest earlier outbound attempt, whatever the gap.</p></div>
            <Link className="text-teal-700 text-xs font-semibold" href={`/people?callback=called_back&experiment=${encodeURIComponent(exp)}`}>See the people who called back →</Link>
          </div>
          <Stats cols={4} items={[
            { label: "Callback calls", value: nf(ct.callbacks), sub: ct.inbound_calls ? `${ct.callback_pct}% of ${nf(ct.inbound_calls)} inbound calls` : "answering calls from this experiment" },
            { label: "People who called back", value: nf(ct.contacts_called_back), sub: ct.contacts_called ? `${ct.contacts_called_back_pct}% of ${nf(ct.contacts_called)} people called` : "no outbound calls in this selection" },
            { label: "Typical time to call back", value: hoursLabel(ct.median_hours_to_callback), sub: "median, from the outbound attempt" },
            { label: "After a missed call", value: nf(missed), sub: ct.callbacks ? `${pct(missed, ct.callbacks)}% of callbacks followed a busy, failed or unanswered call` : "no callbacks yet" },
          ]} />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="panel p-5"><h3 className="font-bold text-sm">How soon they call back</h3><p className="text-xs muted mb-3">Callbacks by time since the outbound attempt</p>{charts.gap && <ChartCanvas config={charts.gap} />}</div>
            <div className="panel p-5"><h3 className="font-bold text-sm mb-1">What happened on the outbound call</h3><p className="text-xs muted mb-3">Result of the attempt each callback answers</p>
              <div className="space-y-2 text-sm">{C.by_origin_result.length ? C.by_origin_result.map((r: any) => <BarRow key={r.result} label={RESULT[r.result] || pretty(r.result)} n={r.n} max={ct.callbacks} />) : <p className="muted">No callbacks yet</p>}</div></div>
          </div>
          <div className="panel overflow-hidden">
            <div className="p-4 sm:px-5 border-b border-stone-100"><h3 className="font-bold text-sm">Callbacks by agent version</h3><p className="text-xs muted mt-1">Each row is the outbound version that made the call people answered.</p></div>
            <div className="overflow-x-auto"><table className="tbl w-full text-left min-w-[640px]">
              <thead><tr><th>Experiment</th><th className="num">People called</th><th className="num">Called back</th><th className="num">Callback calls</th></tr></thead>
              <tbody>{C.by_experiment.map((e: any) => (
                <tr key={e.experiment_id}>
                  <td><div className={agentNames[e.experiment_id] ? "font-semibold mono" : "font-semibold"}>{agentNames[e.experiment_id] || e.name || e.experiment_id}</div><div className="text-[11px] muted">{e.experiment_id}{e.app_version ? ` · agent v${e.app_version}` : ""}</div></td>
                  <td className="num"><div>{nf(e.contacts_called)}</div><div className="bar mt-1"><i style={{ width: `${pct(e.contacts_called, maxCalled)}%` }} /></div></td>
                  <td className="num"><div className="font-semibold">{e.contacts_called_back_pct ?? 0}%</div><div className="text-[11px] muted">{nf(e.contacts_called_back)}</div></td>
                  <td className="num">{nf(e.callback_calls)}</td>
                </tr>))}</tbody></table></div>
          </div>
        </section>
      )}

      <section className="panel p-5"><h2 className="font-bold text-sm mb-3">What stands out</h2><ul className="space-y-2 text-sm text-stone-700 list-disc pl-5">{bullets.map((b, i) => <li key={i}>{b}</li>)}</ul></section>

      <section className="panel overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-stone-100"><h2 className="font-bold text-sm">Pick-up, call length and prompt by agent version</h2><p className="text-xs muted mt-1">Each row is one agent version. Connected is a share of all attempts; for the hung up, early drop-off, partial and full shares see the outcomes table above.</p></div>
        <div className="overflow-x-auto"><table className="tbl w-full text-left min-w-[760px]">
          <thead><tr>
            <th className="">Experiment</th><th className="num">Attempts</th><th className="num">Connected</th><th className="num">Avg / median</th><th className="num">Caller ended</th><th className="">Prompt</th></tr></thead>
          <tbody>
            {I.by_experiment.map((e: any) => {
              const sub = e.app_version ? `agent v${e.app_version}${e.target_role ? " · " + e.target_role : ""}` : "not part of a tracked campaign";
              return (
                <tr key={e.experiment_id}>
                  <td className=""><div className={agentNames[e.experiment_id] ? "font-semibold mono" : "font-semibold"}>{agentNames[e.experiment_id] || e.name || e.experiment_id}</div><div className="text-[11px] muted">{agentNames[e.experiment_id] ? `${e.name || ""} · ` : ""}{e.experiment_id} · {sub}</div></td>
                  <td className="num"><div>{nf(e.attempts)}</div><div className="bar mt-1"><i style={{ width: `${pct(e.attempts, maxAtt)}%` }} /></div></td>
                  <td className="num"><div className="font-semibold">{pct(e.connected, e.attempts)}%</div><div className="text-[11px] muted">{nf(e.connected)}</div></td>
                  <td className="num">{dur(e.avg_duration)} / {dur(e.median_duration)}</td>
                  <td className="num"><div className="font-semibold">{pct(e.user_ends, e.user_ends + e.agent_ends)}%</div><div className="text-[11px] muted">{nf(e.user_ends)} of {nf(e.user_ends + e.agent_ends)}</div></td>
                  <td className="">{e.prompt_chars ? <button className="text-teal-700 text-xs font-semibold" onClick={() => setPromptId(e.experiment_id)}>{nf(e.prompt_chars)} chars · view</button> : <span className="text-xs muted">not saved</span>}</td>
                </tr>);
            })}
          </tbody></table></div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="panel p-5"><h3 className="font-bold text-sm">When people pick up</h3><p className="text-xs muted mb-3">Attempts (bars) and connect rate (line) by hour of day</p><ChartCanvas config={charts.hour} /></div>
        <div className="panel p-5"><h3 className="font-bold text-sm">Calls per day</h3><p className="text-xs muted mb-3">Attempts and connected calls</p><ChartCanvas config={charts.day} /></div>
        <div className="panel p-5"><h3 className="font-bold text-sm">Who ends the call</h3><p className="text-xs muted mb-3">Connected calls by end reason</p><ChartCanvas config={charts.end} /></div>
      </section>

      <section>
        <div className="mb-3"><h2 className="font-bold text-sm">People to follow up</h2><p className="text-xs muted mt-1">Everyone is placed by their best call so far (these groups are about people, not single calls). Click a group to see the people.</p></div>
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          {order.filter((k) => tot[k]).map((k) => { const d = tot[k], n = d.w + d.c + d.u, s = SEGMENTS[k];
            return (
              <div key={k} className="panel p-4 seg-card" onClick={() => router.push(`/people?segment=${k}&experiment=${encodeURIComponent(exp)}`)}>
                <span className={`chip ${s.cls}`}>{s.label}</span><div className="text-2xl font-semibold mt-3">{nf(n)}</div>
                <div className="text-[11px] muted mt-1">{s.hint}</div><div className="text-[11px] text-stone-400 mt-1">{nf(d.w)} workers · {nf(d.c)} contractors</div>
              </div>); })}
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="panel p-5"><h3 className="font-bold text-sm mb-3">Languages on connected calls</h3><div className="space-y-2 text-sm">{langs.length ? langs.map(([l, n]) => <BarRow key={l} label={pretty(l)} n={n} max={maxL} />) : <p className="muted">No data</p>}</div></div>
        <div className="panel p-5"><h3 className="font-bold text-sm mb-3">Profile data health</h3><div className="space-y-3 text-sm">
          <HRow l="Have a name" a={p.with_name} b={p.total} /><HRow l="Have call-learned details" a={p.with_attributes} b={p.total} /><HRow l="Have imported details" a={p.with_imported_details} b={p.total} />
          {I.attribute_coverage.length > 0 && <div className="text-[11px] muted">Most filled profile fields: {I.attribute_coverage.slice(0, 6).map((a: any) => `${a.key} (${nf(a.n)})`).join(", ")}</div>}
          <div className="text-[11px] muted">CSV imports: {nf(I.imports.rows)} rows ({nf(I.imports.created)} new, {nf(I.imports.existing)} existing, {nf(I.imports.invalid)} invalid)</div></div></div>
      </section>
      <PromptModal id={promptId} onClose={closePrompt} />
    </div>
  );
}
