"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ChartConfiguration } from "chart.js";
import { api } from "@/lib/api";
import { nf } from "@/lib/format";
import ChartCanvas from "@/components/ChartCanvas";
import Stats from "@/components/Stats";
import PromptModal from "@/components/PromptModal";
import { OutcomeTable } from "@/components/OutcomePanels";
import { outcomesError, useOutcomes } from "@/lib/outcomes";

type Row = {
  experiment_id: string; name: string | null; app_version: number | null; target_role: string | null; status: string | null;
  profiles: number; pct: number; generated: number; generated_pct: number;
  avg_fields_generated: number | null; avg_fields_all: number | null; min_fields: number | null; max_fields: number | null;
  workers: number; contractors: number;
};

const num = (v: number | null, d = 1) => (v === null || v === undefined ? "—" : Number(v).toFixed(d));

export default function VersionsPage() {
  const [data, setData] = useState<{ total_profiles: number; total_generated: number; versions: Row[] } | null>(null);
  const [error, setError] = useState("");
  const router = useRouter();
  const [meta, setMeta] = useState<Record<string, { chars?: number; sha256?: string }>>({});
  const [promptId, setPromptId] = useState<string | null>(null);
  const closePrompt = useCallback(() => setPromptId(null), []);
  const [names, setNames] = useState<Record<string, string | null>>({});
  const outcomes = useOutcomes("all");

  useEffect(() => {
    api({ action: "experiments" }).then((j) => {
      const m: Record<string, { chars?: number; sha256?: string }> = {}, an: Record<string, string | null> = {};
      (j.experiments || []).forEach((e: { id: string; agent_name?: string | null; prompt_snapshot_meta?: { chars?: number; sha256?: string } }) => { m[e.id] = e.prompt_snapshot_meta || {}; an[e.id] = e.agent_name ?? null; });
      setMeta(m);
      setNames(an);
    }).catch(() => {});
    api({ action: "versions" }).then((j) => setData(j.versions)).catch((e) => setError(e.message));
  }, []);

  const charts = useMemo(() => {
    if (!data) return null;
    const rows = data.versions;
    const labels = rows.map((r) => r.experiment_id);
    const share: ChartConfiguration = {
      type: "bar",
      data: { labels, datasets: [
        { label: "Credited", data: rows.map((r) => r.profiles), backgroundColor: "#d6d3d1" },
        { label: "With data", data: rows.map((r) => r.generated), backgroundColor: "#0f766e" },
      ] },
      options: { maintainAspectRatio: false, plugins: { legend: { position: "bottom" } }, scales: { y: { beginAtZero: true }, x: { grid: { display: false } } } },
    };
    const avg: ChartConfiguration = {
      type: "bar",
      data: { labels, datasets: [
        { label: "Profiles with data", data: rows.map((r) => r.avg_fields_generated ?? 0), backgroundColor: "#0f766e" },
        { label: "All profiles", data: rows.map((r) => r.avg_fields_all ?? 0), backgroundColor: "#d6d3d1" },
      ] },
      options: { maintainAspectRatio: false, plugins: { legend: { position: "bottom" } }, scales: { y: { beginAtZero: true, title: { display: true, text: "fields per profile" } }, x: { grid: { display: false } } } },
    };
    return { share, avg };
  }, [data]);

  if (error) return <div className="panel p-8 text-center text-sm text-rose-700">{error}</div>;
  if (!data || !charts) return <div className="panel p-8 text-center text-sm muted">Loading versions…</div>;

  const rows = data.versions;
  const maxP = Math.max(1, ...rows.map((r) => r.profiles));
  const totalW = rows.reduce((a, r) => a + r.workers, 0), totalC = rows.reduce((a, r) => a + r.contractors, 0);
  const g = rows.reduce((a, r) => a + r.generated, 0);
  const wAvg = g ? rows.reduce((a, r) => a + (r.avg_fields_generated ?? 0) * r.generated, 0) / g : null;
  const best = [...rows].filter((r) => r.generated >= 10 && r.avg_fields_generated !== null).sort((a, b) => (b.avg_fields_generated ?? 0) - (a.avg_fields_generated ?? 0))[0];

  return (
    <div className="space-y-8">
      <section className="max-w-2xl">
        <h1 className="text-xl font-semibold tracking-tight">Versions</h1>
        <p className="text-sm muted mt-1.5 leading-relaxed">
          Which agent version produced which profiles. Each profile is credited to one version: the experiment of its most recent tagged call, duplicates excluded.
          A field is a filled column in the worker or contractor details. Profiles with no tagged call are listed as “(untagged)”.
        </p>
      </section>

      <Stats cols={4} items={[
        { label: "Profiles", value: nf(data.total_profiles), sub: `${nf(totalW)} workers · ${nf(totalC)} contractors` },
        { label: "With data", value: nf(data.total_generated), sub: `${data.total_profiles ? Math.round((data.total_generated / data.total_profiles) * 1000) / 10 : 0}% have at least one field` },
        { label: "Avg fields", value: num(wAvg), sub: "per profile that has any data" },
        { label: "Richest version", value: best ? best.experiment_id : "—", sub: best ? `${num(best.avg_fields_generated)} fields avg · ${nf(best.generated)} profiles` : "needs 10+ profiles with data" },
      ]} />

      <section className="panel overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--line)] flex items-end justify-between gap-4">
          <div><h2 className="font-semibold">By version</h2><p className="text-xs muted mt-0.5">Click a row for its people. Open the prompt to see exactly what the agent was told.</p></div>
          <Link href="/versions/compare" className="btn btn-ghost whitespace-nowrap">Compare prompts →</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="tbl w-full text-left min-w-[1000px]">
            <thead>
              <tr>
                <th>Version</th>
                <th className="num">Profiles</th>
                <th className="num">Share</th>
                <th className="num">With data</th>
                <th className="num">Avg fields</th>
                <th className="num">All profiles</th>
                <th className="num">Min – max</th>
                <th className="num">W / C</th>
                <th>Prompt</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const link = r.experiment_id !== "(untagged)";
                const m = meta[r.experiment_id];
                return (
                  <tr key={r.experiment_id} className={link ? "row-link" : ""} onClick={link ? () => router.push(`/people?experiment=${encodeURIComponent(r.experiment_id)}`) : undefined}>
                    <td>
                      <div className={names[r.experiment_id] ? "font-medium mono" : "font-medium"}>{names[r.experiment_id] || r.name || r.experiment_id}</div>
                      <div className="text-[11.5px] muted mono mt-0.5">{r.experiment_id}{r.app_version ? ` · agent v${r.app_version}` : ""}{r.status ? ` · ${r.status}` : ""}</div>
                    </td>
                    <td className="num"><div className="font-medium">{nf(r.profiles)}</div><div className="bar mt-1.5 ml-auto w-20"><i style={{ width: `${(r.profiles / maxP) * 100}%` }} /></div></td>
                    <td className="num">{num(r.pct)}%</td>
                    <td className="num"><div className="font-medium">{nf(r.generated)}</div><div className="text-[11.5px] muted">{num(r.profiles ? (r.generated / r.profiles) * 100 : 0)}%</div></td>
                    <td className="num font-medium">{num(r.avg_fields_generated)}</td>
                    <td className="num muted">{num(r.avg_fields_all)}</td>
                    <td className="num muted">{r.min_fields ?? "—"} – {r.max_fields ?? "—"}</td>
                    <td className="num muted">{nf(r.workers)} / {nf(r.contractors)}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      {link ? (
                        <button className="text-left group" onClick={() => setPromptId(r.experiment_id)}>
                          <span className="text-[13px] font-medium text-teal-700 group-hover:underline underline-offset-2">View prompt</span>
                          <span className="block text-[11.5px] muted mono">{m?.chars ? `${nf(m.chars)} chars` : "—"}{m?.sha256 ? ` · ${m.sha256.slice(0, 7)}` : ""}</span>
                        </button>
                      ) : <span className="text-xs muted">n/a</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td>
                <td className="num">{nf(data.total_profiles)}</td>
                <td className="num">100%</td>
                <td className="num">{nf(data.total_generated)}</td>
                <td className="num">{num(wAvg)}</td>
                <td colSpan={4} />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section className="panel overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--line)]"><h2 className="font-semibold">Call outcomes by version</h2><p className="text-xs muted mt-0.5">Share of all call attempts per version: hung up, early drop-off, partial, full, and successful calls.</p></div>
        {outcomes.error ? <p className="p-6 text-sm muted">{outcomesError(outcomes.error)}</p> : outcomes.data ? <OutcomeTable agents={outcomes.data.by_agent} /> : <p className="p-6 text-sm muted">Loading call outcomes…</p>}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="panel p-5"><h3 className="font-semibold text-sm">Profiles per version</h3><p className="text-xs muted mb-4 mt-0.5">Credited vs with any data</p><ChartCanvas config={charts.share} /></div>
        <div className="panel p-5"><h3 className="font-semibold text-sm">Fields per profile</h3><p className="text-xs muted mb-4 mt-0.5">Average filled fields</p><ChartCanvas config={charts.avg} /></div>
      </section>
      <PromptModal id={promptId} onClose={closePrompt} />
    </div>
  );
}
