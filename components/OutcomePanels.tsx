"use client";
import { useMemo } from "react";
import type { ChartConfiguration } from "chart.js";
import { nf, pct, pretty } from "@/lib/format";
import { BUCKETS, agentLabel, connected, outcomesError, useOutcomes, type OutcomeAgent, type Outcomes } from "@/lib/outcomes";
import ChartCanvas from "@/components/ChartCanvas";
import Stats from "@/components/Stats";

/* eslint-disable @typescript-eslint/no-explicit-any */
const TABLE_BUCKETS = ["never_connected", "hung_up", "early_drop", "no_data", "partial", "full", "not_assessed"] as const;

// How "successful" and "full" are defined right now, in words.
function Definition({ config }: { config: Outcomes["config"] }) {
  if (!config.length) return null;
  return (
    <p className="text-[11.5px] muted leading-relaxed">
      Percentages are of <b>all call attempts</b>. Partial and Full need the call to last 30 seconds or more and are judged on core details captured:
      {config.map((c) => (
        <span key={c.segment}> <b>{pretty(c.segment)}</b>: successful = at least {c.success_min_fields} of {c.required_fields.length} ({c.required_fields.map((f) => pretty(f)).join(", ")}); full = all {c.required_fields.length}.</span>
      ))}
      {" "}“Not assessed” = talked 30s+ but no captured data to judge yet, so it is not counted as a failure.
    </p>
  );
}

export function OutcomeSummary({ o }: { o: Outcomes }) {
  const t = o.totals, att = t.attempts, conn = att - t.never_connected;
  return (
    <Stats items={[
      { label: "Successful calls", value: nf(t.successful), sub: `${pct(t.successful, att)}% of attempts · ${pct(t.successful, conn)}% of connected` },
      { label: "Full conversations", value: pct(t.full, att) + "%", sub: `${nf(t.full)} calls, all core details` },
      { label: "Partial conversations", value: pct(t.partial, att) + "%", sub: `${nf(t.partial)} calls, some details` },
      { label: "Hung up <10s", value: pct(t.hung_up, att) + "%", sub: `${nf(t.hung_up)} calls` },
      { label: "Early drop-off <30s", value: pct(t.early_drop, att) + "%", sub: `${nf(t.early_drop)} calls` },
      { label: "Not assessed yet", value: nf(t.not_assessed), sub: `${pct(t.not_assessed, conn)}% of connected calls` },
    ]} />
  );
}

export function OutcomeTable({ agents }: { agents: OutcomeAgent[] }) {
  return (
    <div className="overflow-x-auto"><table className="tbl w-full text-left min-w-[1000px]">
      <thead><tr>
        <th>Agent version</th><th className="num">Attempts</th>
        {TABLE_BUCKETS.map((k) => <th key={k} className="num">{BUCKETS.find((b) => b.key === k)!.short}</th>)}
        <th className="num">Successful</th><th className="num">Successful / connected</th>
      </tr></thead>
      <tbody>
        {agents.map((a) => (
          <tr key={a.experiment_id}>
            <td><div className="font-semibold mono">{agentLabel(a)}</div><div className="text-[11px] muted">{a.agent_name ? a.experiment_id : "no agent name yet"}{a.status ? ` · ${a.status}` : ""}</div></td>
            <td className="num">{nf(a.attempts)}</td>
            {TABLE_BUCKETS.map((k) => <td key={k} className="num"><div className="font-semibold">{pct(a[k], a.attempts)}%</div><div className="text-[11px] muted">{nf(a[k])}</div></td>)}
            <td className="num"><div className="font-semibold">{pct(a.successful, a.attempts)}%</div><div className="text-[11px] muted">{nf(a.successful)}</div></td>
            <td className="num"><div className="font-semibold">{pct(a.successful, connected(a))}%</div><div className="text-[11px] muted">of {nf(connected(a))}</div></td>
          </tr>
        ))}
      </tbody>
    </table></div>
  );
}

function outcomeChart(agents: OutcomeAgent[]): ChartConfiguration {
  const rows = agents.filter((a) => a.attempts >= 20);
  return {
    type: "bar",
    data: {
      labels: rows.map(agentLabel),
      datasets: BUCKETS.map((b) => ({ label: b.short, data: rows.map((a) => pct(a[b.key], a.attempts)), backgroundColor: b.color, _n: rows.map((a) => a[b.key]) } as any)),
    },
    options: {
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom" }, tooltip: { callbacks: { label: (c: any) => `${c.dataset.label}: ${c.parsed.y}% (${c.dataset._n[c.dataIndex]} calls)` } } },
      scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, max: 100, title: { display: true, text: "% of all attempts" } } },
    },
  };
}

// The whole block shown on the Insights screen. Follows the experiment filter.
export default function OutcomePanels({ exp }: { exp: string }) {
  const { data, error, loading } = useOutcomes(exp);
  const chart = useMemo(() => (data ? outcomeChart(data.by_agent) : null), [data]);
  if (error) return <section className="panel p-5 text-sm muted">{outcomesError(error)}</section>;
  if (loading || !data || !chart) return <section className="panel p-8 text-center text-sm muted">Loading call outcomes…</section>;
  return (
    <>
      <section className="space-y-3">
        <div><h2 className="font-bold text-sm">Useful calls</h2><p className="text-xs muted mt-1">How many calls actually gave us what we need, out of every attempt.</p></div>
        <OutcomeSummary o={data} />
        <Definition config={data.config} />
      </section>

      <section className="panel overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-stone-100"><h2 className="font-bold text-sm">Call outcomes by agent version</h2><p className="text-xs muted mt-1">Each row is one agent version. Share of all attempts, with the call count underneath.</p></div>
        <OutcomeTable agents={data.by_agent} />
      </section>

      <section className="panel p-5"><h3 className="font-bold text-sm">Outcome mix</h3><p className="text-xs muted mb-3">Share of each version’s attempts, versions with 20+ attempts</p><ChartCanvas config={chart} /></section>

    </>
  );
}
