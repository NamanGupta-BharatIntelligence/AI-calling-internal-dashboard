"use client";

import { useEffect, useState } from "react";
import CallReview, { statuses } from "./CallReview";
import { inboundApi } from "@/lib/inbound";

const labels = { employer: "Employer", employee: "Employee", unknown: "Unclassified" };
type Direction = keyof typeof labels;
type Row = {
  direction: Direction; day: string | null; outcome: string | null;
  pairs: number; reached: number; sustained: number; captured: number;
  employers: number; employees: number; employers_connected: number; employees_connected: number;
  first_picked_up: number; second_picked_up: number;
  attempts: number; callers: number; recipients: number; successful_callers: number;
  completed: number; callbacks: number; outgoing: number; recordings: number; timed: number; seconds: number | null;
};
const rate = (n: number, total: number) => total ? (100 * n / total).toFixed(1) + "%" : "—";
const duration = (seconds: number) => Math.floor(seconds / 60) + "m " + seconds % 60 + "s";
const colors = { employer: "bg-teal-700", employee: "bg-indigo-500", unknown: "bg-stone-400" };

type Filters = Record<string,string>;
function ParticipantInsights({overall, totals, selected, outcomes, filters, apply}: {
  overall: Row; totals: Row[]; selected: Row[]; outcomes: Map<string, number>; filters: Filters; apply: (f: Filters) => void;
}) {
  const sides = (["employer", "employee"] as const).filter(role => !filters.direction || role === filters.direction).map(role => {
    const other = role === "employer" ? "employee" : "employer";
    const initiated = totals.find(r => r.direction === role);
    const received = totals.find(r => r.direction === other);
    const requested = (outcome: string) => selected.find(r => r.direction === role && r.outcome === outcome)?.attempts ?? 0;
    const people = role === "employer" ? overall.employers : overall.employees;
    const reached = role === "employer" ? overall.employers_connected : overall.employees_connected;
    const pickedUp = (initiated?.first_picked_up ?? 0) + (received?.second_picked_up ?? 0);
    const missed = outcomes.get(role + "_missed") ?? 0;
    const busy = outcomes.get(role + "_busy") ?? 0;
    return {role, people, reached, pickedUp, missed, busy, initiated, received, requested,
      name: role === "employer" ? "Employers" : "Employees"};
  });
  if (!sides.length) return null;
  type Side = typeof sides[number];
  const metrics: [string, (s: Side) => number | string, string?][] = [
    ["Unique people in matches", s => s.people],
    ["Had a conversation", s => s.reached],
    ["No completed conversation", s => s.people - s.reached],
    ["Total attempts initiated", s => s.initiated?.attempts ?? 0],
    ["Outgoing calls with an Exotel ID", s => s.initiated?.outgoing ?? 0],
    ["Incoming callbacks made", s => s.initiated?.callbacks ?? 0],
    ["Connected as initiator", s => s.initiated?.completed ?? 0],
    ["Couldn’t start", s => s.requested("submission_failed"), "submission_failed"],
    ["Failed after starting", s => s.requested("failed"), "failed"],
    ["Canceled attempts", s => s.requested("canceled"), "canceled"],
    ["Answered Exotel’s call after requesting it", s => s.initiated?.first_picked_up ?? 0],
  ];
  if (!filters.direction) metrics.push(
    ["Connected as recipient", s => s.received?.completed ?? 0],
    ["Answered the other side’s call", s => s.received?.second_picked_up ?? 0],
    ["Total pickups as initiator or recipient", s => s.pickedUp],
  );
  metrics.push(
    ["Didn’t pick up", s => s.missed, "missed"],
    ["Line busy", s => s.busy, "busy"],
    [filters.direction ? "Pickup rate on requested calls" : "Pickup rate across all rings", s => rate(s.pickedUp, s.pickedUp + s.missed + s.busy)],
  );
  return <section className="panel p-5">
    <h2 className="font-semibold">{filters.direction ? labels[sides[0].role] + " activity" : "What happened on each side"}</h2>
    <div className="overflow-x-auto">
      <table className="w-full text-sm mt-3 tabular-nums">
        <thead><tr><th className="text-left muted font-medium">People</th>
          {sides.map(s => <th key={s.role} className="text-right py-2 pl-3">
            <span className={"inline-block size-2 rounded-full mr-2 " + colors[s.role]} />{s.name}
          </th>)}
        </tr></thead>
        <tbody>{metrics.map(([label, value, status], i) => <tr key={label} className="border-t border-stone-100">
          <th scope="row" className="py-2 text-left font-normal">
            {i === 3 && <span className="block text-xs font-semibold muted mb-1">By initiator</span>}
            {label === "Connected as recipient" && <span className="block text-xs font-semibold muted mb-1">By participant</span>}{label}
          </th>
          {sides.map(s => {
            const byInitiator = status !== "missed" && status !== "busy";
            const key = byInitiator ? status : s.role + "_" + status;
            const active = filters.status === key && (!byInitiator || filters.direction === s.role);
            return <td key={s.role} className="text-right font-semibold pl-3">
              {status && value(s) !== 0 ? <button type="button" className="text-teal-800 underline underline-offset-4 px-2 py-1"
                aria-label={s.name + " · " + label + " · " + value(s)} aria-pressed={active}
                onClick={() => apply({...filters, status: active ? "" : key!,
                  ...(byInitiator ? {direction: active ? "" : s.role} : {})})}>{value(s)}</button> : value(s)}
            </td>;
          })}
        </tr>)}</tbody>
      </table>
    </div>

  </section>;
}

function Report({ rows, filters, apply }: { rows: Row[]; filters: Filters; apply: (f: Filters) => void }) {
  const [expanded, setExpanded] = useState(false);
  const selected = rows.filter(r => r.direction && (!filters.direction || r.direction === filters.direction));
  const overall = filters.direction ? selected.find(r => !r.day && !r.outcome) : rows.find(r => !r.direction);
  if (!overall) return <p className="panel p-8 text-center">No calls match these filters. Try a wider date range or reset filters.</p>;
  const totals = (Object.keys(labels) as Direction[]).flatMap(role =>
    selected.filter(r => r.direction === role && !r.day && !r.outcome));
  const sum = (key: "attempts" | "completed" | "seconds" | "timed" | "callbacks" | "recordings") =>
    totals.reduce((n, r) => n + (r[key] ?? 0), 0);
  const daily = new Map<string, Row[]>();
  const outcomes = new Map<string, number>();
  for (const r of selected) {
    if (r.day) daily.set(r.day, [...daily.get(r.day) ?? [], r]);
    if (r.outcome) outcomes.set(r.outcome, (outcomes.get(r.outcome) ?? 0) + r.attempts);
  }
  const days = Array.from(daily, ([day, records]) => ({
    day, records, count: records.reduce((n, r) => n + r.attempts, 0),
  }));
  const peak = Math.max(...days.map(d => d.count));
  const attempts = sum("attempts"), completed = sum("completed"), timed = sum("timed");
  return <>
    <section className="panel px-4 py-2">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] pb-1">
      <strong>{filters.direction ? labels[overall.direction] + " · " : ""}{attempts} attempts</strong>
      <button type="button" className="text-teal-800 hover:underline" aria-pressed={filters.status === "completed"}
        onClick={() => apply({...filters, status: filters.status === "completed" ? "" : "completed"})}>
        {completed} connected · {rate(completed, attempts)}
      </button>
      {([["incoming", "Incoming", overall.callbacks], ["outgoing", "Outgoing", overall.outgoing]] as const)
        .filter(([key]) => !filters.kind || filters.kind === key)
        .map(([key, label, count]) => <button type="button" key={key} aria-pressed={filters.kind === key}
          className={filters.kind === key ? "font-semibold text-teal-800 underline" : "hover:underline"}
          onClick={() => apply({...filters, kind: filters.kind === key ? "" : key})}>
          {label} · {count}
        </button>)}
      <button className="ml-auto py-1 font-medium text-teal-800 hover:underline" type="button"
        aria-expanded={expanded} aria-controls="exotel-details" onClick={() => setExpanded(!expanded)}>
        {expanded ? "Less detail ▴" : "More insights ▾"}
      </button>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full whitespace-nowrap text-right text-[13px]" aria-label="Connections by initiator">
        <thead className="text-xs muted"><tr>
          <th className="text-left font-medium">Call started by</th>
          {["Attempts", "Both connected", "Not connected", "Connection rate"].map(label =>
            <th key={label} className="font-medium py-1 pl-3">{label}</th>)}
        </tr></thead>
        <tbody>{totals.map(r => <tr key={r.direction} className="border-t border-stone-100">
          <th scope="row" className="text-left font-medium py-1.5">
            <span className={"inline-block size-2 rounded-full mr-2 " + colors[r.direction]} />
            <button type="button" aria-pressed={filters.direction === r.direction} className="hover:underline"
              onClick={() => apply({...filters, direction: filters.direction === r.direction ? "" : r.direction})}>
              {r.direction === "employee" ? "Employee" : r.direction === "employer" ? "Employer" : "Unknown"}
            </button>
          </th>
          <td className="pl-3">{r.attempts}</td>
          <td className="pl-3">{r.completed}</td>
          <td className="pl-3">{r.attempts - r.completed}</td>
          <td className="pl-3 font-semibold">{rate(r.completed, r.attempts)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    </section>
    <div id="exotel-details" hidden={!expanded} className="space-y-3">
    {expanded && <>
    <div className={filters.direction ? "grid" : "grid gap-4 sm:grid-cols-2"}>
      {(Object.keys(labels) as Direction[]).map(direction => {
        const r = rows.find(x => x.direction === direction && !x.day && !x.outcome);
        if (filters.direction && filters.direction !== direction) return null;
        if (!r && direction === "unknown") return null;
        return <section key={direction} className="panel p-5">
          <h2 className="flex items-center gap-2 font-semibold"><span className={"size-3 rounded-sm " + colors[direction]} />{labels[direction]}</h2>
          <p className="my-3"><strong className="text-4xl tracking-tight">{r?.callers ?? 0}</strong> unique callers</p>
          <p className="text-sm muted">{r?.successful_callers ?? 0} with a completed call · {r?.recipients ?? 0} unique recipients attempted</p>
          <div className="mt-4 flex flex-wrap justify-between gap-2 border-t border-stone-200 pt-3 text-sm">
            <span>{r?.attempts ?? 0} attempts</span><span>{r?.completed ?? 0} completed</span>
            <b>{rate(r?.completed ?? 0, r?.attempts ?? 0)} completion</b>
          </div>
        </section>;
      })}
    </div>
    <section className="panel p-4 overflow-x-auto">
      <h2 className="font-semibold mb-2">Connection quality</h2>
      <table className="w-full text-right text-sm whitespace-nowrap" aria-label="Connection quality by initiator">
        <thead className="text-xs muted"><tr>
          <th className="font-medium py-2 text-left">Call started by</th>
          {["Calls connected", "Pairs connected", "30s+ of timed calls", "Connected with audio"].map(title =>
            <th key={title} className="pl-4 font-medium">{title}</th>)}
        </tr></thead>
        <tbody>{(filters.direction ? totals : [overall, ...totals]).map(r => <tr key={r.direction || "all"} className="border-t border-stone-100">
          <th scope="row" className="font-medium py-2 text-left">{!r.direction ? "Overall" :
            r.direction === "employee" ? "Employee" : r.direction === "employer" ? "Employer" : "Unknown"}</th>
          {[[r.completed, r.attempts], [r.reached, r.pairs], [r.sustained, r.timed], [r.captured, r.completed]].map(([n,d],i) =>
            <td key={i} className="pl-4"><strong>{rate(n,d)}</strong>
              {d > 0 && <span className="text-xs muted ml-2">{n}/{d}</span>}</td>)}
        </tr>)}</tbody>
      </table>
    </section>
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[
        ["Attempts", attempts, sum("callbacks") + " callbacks"],
        ["Completed", completed, rate(completed, attempts) + " of attempts"],
        ["Conversation time", timed ? duration(sum("seconds")) : "—", timed + " of " + completed + " completed calls timed"],
        ["Average conversation", timed ? duration(Math.round(sum("seconds") / timed)) : "—", sum("recordings") + " recordings stored"],
      ].map(([label, value, detail]) => <div key={label} className="panel p-4">
        <dt className="text-sm muted">{label}</dt><dd className="text-2xl font-semibold my-1">{value}</dd>
        <dd className="text-xs muted">{detail}</dd>
      </div>)}
    </dl>
    <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
      <ParticipantInsights overall={overall} totals={totals} selected={selected} outcomes={outcomes} filters={filters} apply={apply} />
      <div className="space-y-4">
      <section className="panel p-5">
        <h3 className="font-semibold mb-2">Attempts by initiator · IST</h3>
        <div className="flex flex-wrap gap-3 mb-3 text-xs muted">
          {totals.map(r => <span key={r.direction}><span className={"inline-block size-2 rounded-full mr-1 " + colors[r.direction]} />
            {r.direction === "employer" ? "Employer" : r.direction === "employee" ? "Employee" : "Unknown"} · {r.attempts}</span>)}
        </div>
        <div className="max-h-80 overflow-auto space-y-3 text-xs tabular-nums">
          {days.reverse().map(({day, records, count}) => <div key={day} className="flex gap-3 items-center">
            <span>{day}</span><div className="flex flex-1 h-4 bg-stone-100 rounded overflow-hidden">
              {records.map(r => <span key={r.direction} className={colors[r.direction]}
                title={labels[r.direction] + " · " + r.attempts + " attempts · " + r.completed + " completed"}
                style={{width: 100 * r.attempts / peak + "%"}} />)}
            </div><b className="w-10 text-right">{count}</b>
          </div>)}
        </div>
      </section>
      <section className="panel p-5">
        <h3 className="font-semibold mb-4">Call status · select to filter</h3>
        {[...outcomes].sort((a,b) => b[1]-a[1]).map(([name, count]) =>
          <button key={name} onClick={() => apply({...filters, status: filters.status === name ? "" : name})} className="flex w-full hover:bg-teal-50 gap-3 py-2 border-b border-stone-100 text-sm">
            <span className="mr-auto">{statuses[name] ?? name.replace(/[_-]/g, " ")}</span>
            <b>{count}</b><span className="muted text-right w-16">{rate(count, attempts)}</span>
          </button>)}
      </section>
      </div>
    </div>

    </>}
    </div>
    <CallReview key={JSON.stringify(filters)} filters={filters} />
  </>;
}

const choices: Record<string, Record<string,string>> = {
  kind: {"": "All directions", incoming: "Incoming", outgoing: "Outgoing", unconfirmed: "No Exotel call ID"},
  status: {"": "All outcomes", ...statuses},
  direction: {"": "All initiators", ...labels},
  audio: {"": "All recordings", ready: "Audio available", missing: "No audio available", pending: "Upload pending"},
  length: {"": "All durations", short: "Under 30s", medium: "30s to 1m 59s", long: "2 minutes or more", unknown: "Duration missing"},
};

function istDay(offset: number) {
  return new Date(Date.now() + (330 + offset * 1440) * 60000).toISOString().slice(0,10);
}

export default function ExotelPage() {
  const [query, setQuery] = useState<Filters>({});
  const [draft, setDraft] = useState<Filters>({});
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  function apply(next: Filters) {
    setRows(null);
    setError("");
    setDraft(next);
    setQuery({...next});
  }
  useEffect(() => {
    let active = true;
    inboundApi<{rows: Row[]}>({action: "exotel_analytics", filters: query})
      .then(data => { if (active) setRows(data.rows); })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [query]);
  return <div className="space-y-3 tabular-nums">
    <header className="flex flex-wrap gap-3 items-center justify-between">
      <div><h1 className="text-2xl font-semibold tracking-tight">Exotel analytics</h1>
        <p className="text-sm muted mt-1">Match calls · {query.start || "Beginning"} – {query.end || "Now"} (IST)</p></div>
      <button className="btn btn-ghost" onClick={() => apply(query)}>Refresh</button>
    </header>
    <form className="panel p-4 space-y-3" onSubmit={e => { e.preventDefault(); apply(draft); }}>
      <div className="flex flex-wrap gap-2">
        {[1,7,30,90].map(n => <button type="button" className="btn btn-ghost" key={n}
          onClick={() => apply({...draft,start:istDay(1-n),end:istDay(0)})}>{n===1 ? "Today" : "Last "+n+" days"}</button>)}
        <button type="button" className="btn btn-ghost" onClick={() => apply({...draft,start:"",end:""})}>All time</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {["start","end"].map(k => <label key={k} className="text-xs muted capitalize">{k} date
          <input type="date" value={draft[k] || ""} onChange={e => apply({...draft,[k]:e.target.value})}
            className="panel block w-full mt-1 p-2 text-sm" /></label>)}
        <label className="text-xs muted sm:col-span-2">Search calls
          <input className="panel block w-full mt-1 p-2 text-sm" placeholder="Employer or employee name"
            value={draft.search || ""} maxLength={100} onChange={e => setDraft({...draft,search:e.target.value})} /></label>
        {Object.entries(choices).map(([key,options]) => <label key={key} className="text-xs muted capitalize">
          {({kind:"Call direction",direction:"Call started by",status:"Call outcome",length:"Duration",audio:"Recording"} as Filters)[key] || key}
          <select className="panel block w-full mt-1 p-2 text-sm" value={draft[key] || ""}
            onChange={e => apply({...draft,[key]:e.target.value})}>
            {draft[key] && !options[draft[key]] && <option>{draft[key]}</option>}
            {Object.entries(options).map(([v,label]) => <option key={v} value={v}>{label}</option>)}
          </select>
        </label>)}
        <div className="flex items-end gap-2 sm:col-span-2">
          <button type="submit" className="btn btn-primary">Search</button>
          <button type="button" className="btn btn-ghost" onClick={() => apply({})}>Reset all</button>
        </div>
      </div>
      {draft.search !== query.search && <p className="text-xs muted">Press Enter to search.</p>}
    </form>
    {error ? <p role="alert" className="text-red-700">{error}</p> : rows ? <Report rows={rows} filters={query} apply={apply} /> : <p role="status">Loading call analytics…</p>}
  </div>;
}
