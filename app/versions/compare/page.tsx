"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { diffLines, diffWords } from "diff";
import FilterStatus, { submitFiltersOnEnter, useAutoApplyFilters } from "@/components/FilterStatus";
import { api } from "@/lib/api";
import { dateTime, nf, pct } from "@/lib/format";
import { BUCKET, connected, previousVersion, useOutcomes, verdict, type BucketKey } from "@/lib/outcomes";

type VRow = { experiment_id: string; name: string | null; app_version: number | null; profiles: number; pct: number; generated: number; avg_fields_generated: number | null; avg_fields_all: number | null };
type Prompt = { id: string; name: string; text: string; chars: number; at?: string; sha?: string };
type Seg = { t: "same" | "add" | "del"; v: string };
type Line = { kind: "ctx" | "add" | "del"; segs: Seg[]; a?: number; b?: number };

const CONTEXT = 3;
const fx = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? "—" : Number(v).toFixed(d));

function buildLines(a: string, b: string): Line[] {
  const parts = diffLines(a, b);
  const out: Line[] = [];
  let ia = 1, ib = 1;
  const split = (v: string) => v.replace(/\n$/, "").split("\n");
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p.added && !p.removed) {
      split(p.value).forEach((l) => out.push({ kind: "ctx", segs: [{ t: "same", v: l }], a: ia++, b: ib++ }));
      continue;
    }
    const next = parts[i + 1];
    // a removed block directly followed by an added block is an edit: highlight the words that changed
    if (p.removed && next?.added) {
      const del = split(p.value), add = split(next.value);
      const paired = del.length === add.length;
      del.forEach((l, k) => {
        const segs: Seg[] = paired ? diffWords(l, add[k]).filter((d) => !d.added).map((d) => ({ t: d.removed ? "del" : "same", v: d.value })) : [{ t: "del", v: l }];
        out.push({ kind: "del", segs, a: ia++ });
      });
      add.forEach((l, k) => {
        const segs: Seg[] = paired ? diffWords(del[k], l).filter((d) => !d.removed).map((d) => ({ t: d.added ? "add" : "same", v: d.value })) : [{ t: "add", v: l }];
        out.push({ kind: "add", segs, b: ib++ });
      });
      i++;
      continue;
    }
    split(p.value).forEach((l) => out.push(p.added ? { kind: "add", segs: [{ t: "add", v: l }], b: ib++ } : { kind: "del", segs: [{ t: "del", v: l }], a: ia++ }));
  }
  return out;
}

// Hide long runs of unchanged lines, keeping CONTEXT lines around every change.
function fold(lines: Line[]) {
  const keep = new Array(lines.length).fill(false);
  lines.forEach((l, i) => { if (l.kind !== "ctx") for (let k = Math.max(0, i - CONTEXT); k <= Math.min(lines.length - 1, i + CONTEXT); k++) keep[k] = true; });
  const items: ({ line: Line } | { hidden: number; from: number })[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (keep[i]) { items.push({ line: lines[i] }); continue; }
    let j = i;
    while (j < lines.length && !keep[j]) j++;
    items.push({ hidden: j - i, from: i });
    i = j - 1;
  }
  return items;
}

function Compare() {
  const router = useRouter();
  const sp = useSearchParams();
  const [versions, setVersions] = useState<VRow[] | null>(null);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState<{ key: string; a?: Prompt; b?: Prompt; error?: string } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [selection, setSelection] = useState<{ base: string; before: string; after: string } | null>(null);
  const oc = useOutcomes("all");

  useEffect(() => {
    api({ action: "versions" }).then((j) => setVersions((j.versions.versions as VRow[]).filter((r) => r.experiment_id !== "(untagged)"))).catch((e) => setError(e.message));
  }, []);

  const ids = versions?.map((v) => v.experiment_id) || [];
  // Default pair: the newest named agent against the version before it (same segment and direction).
  const agents = oc.data?.by_agent || [];
  const newest = agents.filter((x) => x.agent_name && ids.includes(x.experiment_id)).sort((x, y) => String(y.started_at ?? "").localeCompare(String(x.started_at ?? "")))[0];
  const before = newest ? previousVersion(agents, newest.experiment_id) : null;
  const pair = before && newest && ids.includes(before.experiment_id) ? [before.experiment_id, newest.experiment_id] : null;
  const a = sp.get("a") && ids.includes(sp.get("a")!) ? sp.get("a")! : pair ? pair[0] : ids.includes("worker_v2") ? "worker_v2" : ids[0];
  const b = sp.get("b") && ids.includes(sp.get("b")!) ? sp.get("b")! : pair ? pair[1] : ids.includes("worker_v3") ? "worker_v3" : ids[1] ?? ids[0];
  const nameOf = (id: string) => agents.find((x) => x.experiment_id === id)?.agent_name || id;
  const key = `${a}|${b}`;
  const draft = selection?.base === key ? selection : { base: key, before: a, after: b };
  const pending = draft.before !== a || draft.after !== b;
  const filterForm = useAutoApplyFilters(draft, pending);

  useEffect(() => {
    if (!a || !b) return;
    const get = (id: string) => api({ action: "prompt", experiment_id: id }).then((j): Prompt => {
      const x = j.experiment;
      return { id, name: x.name || id, text: x.prompt_snapshot || "", chars: x.prompt_snapshot_meta?.chars ?? (x.prompt_snapshot || "").length, at: x.prompt_snapshot_at, sha: x.prompt_snapshot_meta?.sha256 };
    });
    Promise.all([get(a), get(b)]).then(([pa, pb]) => setLoaded({ key, a: pa, b: pb })).catch((e) => setLoaded({ key, error: e.message }));
  }, [key, a, b]);

  const ready = useMemo(() => (loaded?.key === key && loaded.a && loaded.b ? { a: loaded.a, b: loaded.b } : null), [loaded, key]);
  const lines = useMemo(() => (ready ? buildLines(ready.a.text, ready.b.text) : []), [ready]);
  const stats = useMemo(() => {
    const add = lines.filter((l) => l.kind === "add").length, del = lines.filter((l) => l.kind === "del").length;
    const same = lines.filter((l) => l.kind === "ctx").length;
    return { add, del, same, similarity: lines.length ? Math.round((same / (same + Math.max(add, del))) * 100) : 100 };
  }, [lines]);
  const items = useMemo(() => (showAll ? lines.map((line) => ({ line })) : fold(lines)), [lines, showAll]);

  const go = (na: string, nb: string) => { setOpen(new Set()); router.replace(`/versions/compare?a=${encodeURIComponent(na)}&b=${encodeURIComponent(nb)}`); };

  if (error) return <div className="panel p-8 text-center text-sm text-rose-700">{error}</div>;
  if (!versions || oc.loading) return <div className="panel p-8 text-center text-sm muted">Loading…</div>;

  const va = versions.find((v) => v.experiment_id === a)!, vb = versions.find((v) => v.experiment_id === b)!;
  const opts = versions.map((v) => <option key={v.experiment_id} value={v.experiment_id}>{nameOf(v.experiment_id)}{nameOf(v.experiment_id) !== v.experiment_id ? ` · ${v.experiment_id}` : v.app_version ? ` (agent v${v.app_version})` : ""}</option>);

  const A = agents.find((x) => x.experiment_id === a), B = agents.find((x) => x.experiment_id === b);
  const call = A && B ? verdict(A, B) : null;
  const callConn = A && B ? verdict(A, B, "connected") : null;
  const toneCls = { good: "bg-emerald-50 border-emerald-200 text-emerald-900", bad: "bg-rose-50 border-rose-200 text-rose-900", flat: "bg-stone-50 border-stone-200 text-stone-700", warn: "bg-amber-50 border-amber-200 text-amber-900" };
  // Share of all attempts; for "bad" rows a rise is red, for "good" rows a rise is green.
  const outRow = (label: string, get: (x: NonNullable<typeof A>) => number, dir: "good" | "bad" | "neutral") => {
    if (!A || !B) return null;
    const x = pct(get(A), A.attempts), y = pct(get(B), B.attempts), d = Math.round((y - x) * 10) / 10;
    const cls = d === 0 || dir === "neutral" ? "muted" : (d > 0) === (dir === "good") ? "text-emerald-700" : "text-rose-700";
    return <tr key={label}><td>{label}</td><td className="num">{x}% <span className="text-[11px] muted">({nf(get(A))})</span></td><td className="num">{y}% <span className="text-[11px] muted">({nf(get(B))})</span></td><td className={`num font-medium ${cls}`}>{d > 0 ? "+" : ""}{d} pts</td></tr>;
  };
  const bucketRow = (k: BucketKey, dir: "good" | "bad" | "neutral") => outRow(BUCKET[k].label, (x) => x[k], dir);


  const metric = (label: string, f: (v: VRow) => number | null, d = 1, suffix = "") => {
    const x = f(va), y = f(vb), delta = x !== null && y !== null ? y - x : null;
    return (
      <tr key={label}>
        <td>{label}</td>
        <td className="num">{fx(x, d)}{suffix}</td>
        <td className="num">{fx(y, d)}{suffix}</td>
        <td className={`num font-medium ${delta === null || Math.abs(delta) < 1e-9 ? "muted" : delta > 0 ? "text-emerald-700" : "text-rose-700"}`}>{delta === null ? "—" : `${delta > 0 ? "+" : ""}${delta.toFixed(d)}${suffix}`}</td>
      </tr>
    );
  };

  return (
    <div className="space-y-8">
      <section>
        <Link href="/versions" className="text-xs muted hover:text-[var(--ink)]">← Versions</Link>
        <h1 className="text-xl font-semibold tracking-tight mt-2">Compare prompts</h1>
        <p className="text-sm muted mt-1.5 max-w-2xl leading-relaxed">What changed between two agent prompts, next to how each version performed on profile data. Different versions also reached different people, so read results as a lead, not proof.</p>
      </section>

      <form ref={filterForm} className="space-y-3" onKeyDown={submitFiltersOnEnter}
        onSubmit={(event) => { event.preventDefault(); if (pending) go(draft.before, draft.after); }}>
        <div className="flex flex-wrap items-end gap-3">
          <label><span className="label block mb-1">Before</span><select className="field min-w-52" value={draft.before}
            onChange={(event) => setSelection({ ...draft, before: event.target.value })}>{opts}</select></label>
          <button type="button" className="btn btn-ghost" onClick={() => setSelection({ ...draft, before: draft.after, after: draft.before })} aria-label="Swap">⇄ Swap</button>
          <label><span className="label block mb-1">After</span><select className="field min-w-52" value={draft.after}
            onChange={(event) => setSelection({ ...draft, after: event.target.value })}>{opts}</select></label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FilterStatus applied={[`Before · ${nameOf(a)}`, `After · ${nameOf(b)}`]} pending={pending}
            applying={loaded?.key !== key} />
          <button type="submit" className="btn btn-primary">Apply</button>
        </div>
      </form>

      {A && B && (
        <section className="panel overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--line)]"><h2 className="font-semibold">Useful calls</h2><p className="text-xs muted mt-0.5">Share of all call attempts, before vs after. “Successful” means enough core details were captured on the call.</p></div>
          {call && callConn && <div className={`mx-5 mt-4 rounded-lg border px-4 py-3 text-sm ${toneCls[call.tone]}`}>
            <div><b>Of all attempts:</b> {call.text}</div>
            <div className="mt-1"><b>Of connected calls:</b> {callConn.text}</div>
            <span className="block text-[11.5px] opacity-80 mt-2">Two-proportion z-test on successful calls. “Of connected calls” leaves out how many people picked up, so it isolates the agent. Versions reached different people, so read this as a lead, not proof.</span>
          </div>}
          <table className="tbl w-full text-left mt-2">
            <thead><tr><th>Metric</th><th className="num">{nameOf(a)}</th><th className="num">{nameOf(b)}</th><th className="num">Change</th></tr></thead>
            <tbody>
              <tr key="attempts"><td>Call attempts</td><td className="num">{nf(A.attempts)}</td><td className="num">{nf(B.attempts)}</td><td className="num muted">—</td></tr>
              {outRow("Successful calls (of all attempts)", (x) => x.successful, "good")}
              {(() => { const x = pct(A.successful, connected(A)), y = pct(B.successful, connected(B)), d = Math.round((y - x) * 10) / 10; return <tr key="succ-conn"><td>Successful calls (of connected calls)</td><td className="num">{x}% <span className="text-[11px] muted">({nf(A.successful)} of {nf(connected(A))})</span></td><td className="num">{y}% <span className="text-[11px] muted">({nf(B.successful)} of {nf(connected(B))})</span></td><td className={`num font-medium ${d === 0 ? "muted" : d > 0 ? "text-emerald-700" : "text-rose-700"}`}>{d > 0 ? "+" : ""}{d} pts</td></tr>; })()}
              {bucketRow("full", "good")}
              {bucketRow("partial", "good")}
              {bucketRow("no_data", "bad")}
              {bucketRow("early_drop", "bad")}
              {bucketRow("hung_up", "bad")}
              {bucketRow("never_connected", "neutral")}
              {bucketRow("not_assessed", "neutral")}
            </tbody>
          </table>
        </section>
      )}

      <section className="panel overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--line)]"><h2 className="font-semibold">Profile data</h2><p className="text-xs muted mt-0.5">Profiles credited to each version and how much data they hold</p></div>
        <table className="tbl w-full text-left">
          <thead><tr><th>Metric</th><th className="num">{a}</th><th className="num">{b}</th><th className="num">Change</th></tr></thead>
          <tbody>
            {metric("Profiles", (v) => v.profiles, 0)}
            {metric("With data", (v) => v.generated, 0)}
            {metric("Share with data", (v) => (v.profiles ? (v.generated / v.profiles) * 100 : null), 1, "%")}
            {metric("Avg fields (profiles with data)", (v) => v.avg_fields_generated)}
            {metric("Avg fields (all profiles)", (v) => v.avg_fields_all)}
          </tbody>
        </table>
      </section>

      <section className="panel overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--line)] flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold">Prompt changes</h2>
            {ready && <p className="text-xs muted mt-0.5 tnum">
              <span className="text-emerald-700 font-medium">+{nf(stats.add)}</span> added · <span className="text-rose-700 font-medium">−{nf(stats.del)}</span> removed lines · {nf(ready.a.chars)} → {nf(ready.b.chars)} chars ({ready.b.chars - ready.a.chars >= 0 ? "+" : ""}{nf(ready.b.chars - ready.a.chars)}) · about {stats.similarity}% unchanged
            </p>}
          </div>
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show unchanged lines</label>
        </div>
        {ready && <div className="px-5 py-2.5 border-b border-[var(--line)] grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11.5px] muted">
          <div><span className="mono">{ready.a.id}</span> · saved {dateTime(ready.a.at)} · {ready.a.sha?.slice(0, 7)}</div>
          <div><span className="mono">{ready.b.id}</span> · saved {dateTime(ready.b.at)} · {ready.b.sha?.slice(0, 7)}</div>
        </div>}
        {loaded?.key === key && loaded.error && <p className="p-6 text-sm text-rose-700">{loaded.error}</p>}
        {!ready && !loaded?.error && <p className="p-6 text-sm muted">Loading prompts…</p>}
        {ready && stats.add + stats.del === 0 && <p className="p-6 text-sm muted">These two prompts are identical.</p>}
        {ready && stats.add + stats.del > 0 && (
          <div className="overflow-x-auto"><div className="min-w-[640px] mono leading-[1.6]">
            {items.map((it, i) => {
              if ("hidden" in it) {
                if (open.has(it.from)) return lines.slice(it.from, it.from + it.hidden).map((l, k) => <Row key={`${i}-${k}`} l={l} />);
                return <button key={i} className="w-full text-left px-5 py-1 bg-[#f7f6f4] text-[11.5px] muted hover:text-[var(--ink)] border-y border-[var(--line)]" onClick={() => setOpen(new Set(open).add(it.from))}>··· {it.hidden} unchanged line{it.hidden === 1 ? "" : "s"}</button>;
              }
              return <Row key={i} l={it.line} />;
            })}
          </div></div>
        )}
      </section>
    </div>
  );
}

function Row({ l }: { l: Line }) {
  const bg = l.kind === "add" ? "bg-emerald-50" : l.kind === "del" ? "bg-rose-50" : "";
  const mark = l.kind === "add" ? "+" : l.kind === "del" ? "−" : " ";
  return (
    <div className={`flex ${bg}`}>
      <span className="w-10 shrink-0 text-right pr-2 text-stone-400 select-none tnum">{l.a ?? ""}</span>
      <span className="w-10 shrink-0 text-right pr-2 text-stone-400 select-none tnum">{l.b ?? ""}</span>
      <span className={`w-5 shrink-0 select-none ${l.kind === "add" ? "text-emerald-700" : l.kind === "del" ? "text-rose-700" : "text-stone-300"}`}>{mark}</span>
      <span className="flex-1 whitespace-pre-wrap break-words pr-5">
        {l.segs.map((s, i) => <span key={i} className={s.t === "add" ? "bg-emerald-200/70 rounded-sm" : s.t === "del" ? "bg-rose-200/70 rounded-sm" : ""}>{s.v}</span>)}
        {l.segs.every((s) => !s.v) && " "}
      </span>
    </div>
  );
}

export default function ComparePage() { return <Suspense fallback={null}><Compare /></Suspense>; }
