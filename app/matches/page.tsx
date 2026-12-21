"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ProfileDrawer from "@/components/ProfileDrawer";
import { inboundApi } from "@/lib/inbound";
import type { api } from "@/lib/api";

type Role = "employee" | "employer";
type Terms = { skills: string[]; locations: string[]; wage: number | null; period: string | null;
  minimum?: number; maximum?: number; team?: boolean; details?: Record<string, string> };
type Person = {
  profile_id: string; name: string | null; phone_suffix: string; caller_type: Role;
  terms: Terms | null;
  options?: Terms[]; calls_reviewed?: number; reason?: string; strength?: string;
  checks?: Record<"skills" | "locations" | "wage", boolean | null>;
};
const labels = { employee: "Employees", employer: "Employers" };
const request = (payload: Record<string, unknown>) => inboundApi({ ...payload, scope: "people" }) as ReturnType<typeof api>;

const fields = ["skills", "locations", "wage"] as const;
type Field = typeof fields[number];
const titles = { skills: "Skill", locations: "Location", wage: "Wage" };
const colors = {
  skills: "bg-teal-50 text-teal-800",
  locations: "bg-sky-50 text-sky-800",
  wage: "bg-violet-50 text-violet-800",
};
function value(p: Person, field: Field) {
  const t = p.terms;
  if (!t) return "";
  if (field === "wage") {
    if (!t.wage) return "";
    const amount = t.minimum && t.maximum && t.minimum !== t.maximum
      ? [t.minimum, t.maximum].map(v => v.toLocaleString("en-IN")).join("–") : t.wage.toLocaleString("en-IN");
    return "₹" + amount + (t.period ? "/" + t.period : " · unit unknown") + (t.team ? " per team" : "");
  }
  return t[field].join(", ");
}
function identity(p: Person) {
  return <span className="min-w-0 break-words font-semibold">{p.name || "Unnamed"} <span className="inline-block text-xs font-normal muted">•••• {p.phone_suffix}</span></span>;
}

function Requirements({ person, open }: { person: Person; open: () => void }) {
  const hiring = person.caller_type === "employer";
  const headings = hiring ? ["Skill required", "Job location", "Wage offered"] : ["Skills offered", "Preferred location", "Expected wage"];
  return <section className="panel overflow-hidden">
    <div className="flex flex-wrap gap-3 justify-between items-center px-5 py-4 bg-teal-50/70">
      <div className="min-w-0">
        <div className="text-xs text-teal-800 font-medium mb-1">{hiring ? "Employer requests" : "Employee preferences"} · {person.calls_reviewed} calls reviewed</div>
        {identity(person)}
      </div>
      <button className="btn btn-ghost bg-white" onClick={open}>Review calls ↗</button>
    </div>
    {person.options?.length ? person.options.map((terms, index) => <div key={index} className="border-t border-stone-100">
      {person.options!.length > 1 && <div className="px-5 pt-3 text-xs font-semibold text-teal-800">{hiring ? "Opening" : "Preference"} {index + 1}</div>}
      <dl className="grid sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-stone-200">
        {fields.map((k, i) => <div key={k} className="px-5 py-3">
          <dt className="text-xs muted mb-1">{headings[i]}</dt>
          <dd className="font-medium break-words">{value({...person, terms}, k) || "Not available"}</dd>
        </div>)}
      </dl>
      {Object.keys(terms.details || {}).length > 0 && <details className="px-5 pb-3 text-sm">
        <summary className="cursor-pointer text-teal-800">Additional details</summary>
        <dl className="grid sm:grid-cols-2 gap-2 pt-2">{Object.entries(terms.details || {}).map(([label, text]) =>
          <div key={label}><dt className="muted text-xs">{label}</dt><dd>{text}</dd></div>)}</dl>
      </details>}
    </div>) :
      <p className="px-5 py-4 text-sm text-amber-900">No skill, work location or wage has been extracted for this profile. Review the calls to check what was said.</p>}
  </section>;
}

function Profiles({ rows, origin, search, setSearch, open }: {
  rows: Person[]; origin: Person | null; search: string; setSearch: (text: string) => void; open: (p: Person) => void;
}) {
  const [filters, setFilters] = useState<Field[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [only, setOnly] = useState(false);
  const dropdown = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function dismiss(event: Event) {
      const menu = dropdown.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, []);
  const matches = (p: Person, k: Field) => origin ? p.checks?.[k] === true : !!p.options?.some(terms => value({...p, terms}, k));
  const label = (k: Field) => titles[k] + (origin ? " matches" : " available");
  const toggle = (k: Field) => setFilters(old => old.includes(k) ? old.filter(f => f !== k) : [...old, k]);
  const query = search.trim().toLowerCase();
  const visible = rows.filter(p => (!only || selected.has(p.profile_id)) && filters.every(k => matches(p, k)) &&
    (!query || [p.name, p.phone_suffix, ...(p.options || []).flatMap(t => [...t.skills, ...t.locations])].join(" ").toLowerCase().includes(query)));
  const hasMatch = (p: Person) => fields.some(k => p.checks?.[k] === true);
  const top = origin ? visible.filter(p => p.checks?.skills && p.checks.locations !== false && p.checks.wage !== false).slice(0, 3) : [];
  const ordered = top.length ? [...top, ...visible.filter(p => !top.includes(p))] : visible;
  const reset = () => { setOnly(false); setFilters([]); setSearch(""); };
  const clear = () => { setOnly(false); setSelected(new Set()); };
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2">
      <input className="field min-w-0 flex-1 basis-52" aria-label="Search profiles" placeholder="Search name, phone suffix, skill or city" value={search} onChange={e => setSearch(e.target.value)}/>
      <details ref={dropdown} className="relative" onKeyDown={e => {
        if (e.key === "Escape") { e.currentTarget.open = false; e.currentTarget.querySelector("summary")?.focus(); }
      }}>
        <summary className="field list-none cursor-pointer font-medium">{origin ? "Match filters" : "Profile filters"} {filters.length || ""} ▾</summary>
        <div className="panel absolute right-0 z-10 mt-1 p-2 w-60 shadow-lg text-sm">
          <p className="text-xs muted px-2 py-1">Require all selected tags</p>
          {fields.map(k => <label key={k} className="flex items-center gap-2 p-2 rounded cursor-pointer hover:bg-stone-50">
            <input type="checkbox" className="accent-teal-700" checked={filters.includes(k)} onChange={() => toggle(k)}/>
            {label(k)} <span className="ml-auto muted">{rows.filter(p => matches(p, k)).length}</span>
          </label>)}
          <button className="text-teal-700 p-2" onClick={() => setFilters([])}>Clear filters</button>
        </div>
      </details>
    </div>
    <div className="flex gap-2 flex-wrap items-center text-xs">
      <span className="muted" role="status">{visible.length} of {rows.length} profiles</span>
      {filters.map(k => <button key={k} className={"px-2 py-1 rounded-full " + colors[k]} onClick={() => toggle(k)}>{label(k)} ×</button>)}
      {selected.size > 0 && <>
        <button aria-pressed={only} className="ml-auto font-semibold text-teal-800" onClick={() => setOnly(!only)}>{only ? "Show all" : "Show selected"} ({selected.size})</button>
        <button className="muted underline" onClick={clear}>Clear selection</button>
      </>}
    </div>
    {origin && fields.some(k => value(origin, k)) && rows.length > 0 && !rows.some(hasMatch) &&
      <p className="text-sm muted">No confirmed overlap yet. Profiles are available for manual review.</p>}
    {!ordered.length ? <div className="panel p-6 text-center text-sm">No profiles found. {rows.length > 0 && <button onClick={reset} className="underline text-teal-800">Reset filters</button>}</div> :
      <div className="panel overflow-hidden divide-y divide-stone-100">
        {ordered.map((p, i) => {
          const checked = selected.has(p.profile_id);
          const tags = fields.filter(k => matches(p, k));
          return <div key={p.profile_id}>
            {top.length > 0 && (i === 0 || i === top.length) && <h3 className="px-4 py-2 bg-stone-50 text-xs font-semibold text-stone-600">{i ? "Other profiles" : "Top " + top.length + (top.length === 1 ? " match" : " matches")}</h3>}
            <div className={"flex items-center gap-3 pl-4 pr-3 hover:bg-stone-50 " + (checked ? "bg-teal-50" : "")}>
              <input type="checkbox" className="size-4 accent-teal-700 shrink-0" aria-label={"Select " + (p.name || "profile") + " " + p.phone_suffix} checked={checked}
                onChange={() => {
                  const next = new Set(selected);
                  if (checked) next.delete(p.profile_id); else next.add(p.profile_id);
                  setSelected(next);
                  if (!next.size) setOnly(false);
                }}/>
              <button className="flex items-center min-w-0 flex-1 gap-3 py-3 text-left text-sm" onClick={() => open(p)}>
                {i < top.length && <span className="text-teal-800 font-semibold">#{i + 1}</span>}
                <span className="flex flex-1 min-w-0 gap-2 flex-wrap items-center justify-between">
                  {identity(p)}
                  <span className="flex flex-wrap gap-1 min-w-0">
                    {tags.map(k => <span key={k} title={value(p, k)} className={"truncate max-w-44 text-xs px-2 py-1 rounded-full " + colors[k]}>
                      {origin ? "✓ " + label(k) : [...new Set(p.options?.map(terms => value({...p, terms}, k)).filter(Boolean))].join(", ")}
                    </span>)}
                  </span>
                  {origin && p.reason && p.strength !== "Other" && <span className="basis-full text-xs text-stone-600">{p.strength} · {p.reason}</span>}
                </span>
                <span aria-hidden="true" className="text-lg muted">›</span>
              </button>
            </div>
          </div>;
        })}
      </div>}
  </div>;
}

export default function Matches() {
  const [role, setRole] = useState<Role>("employee");
  const [origin, setOrigin] = useState<Person | null>(null);
  const [directorySearch, setDirectorySearch] = useState("");
  const [drawer, setDrawer] = useState<string | null>(null);
  const [version, refresh] = useState(0);
  const [result, setResult] = useState<{ key: string; rows: Person[]; error?: string }>();
  const close = useCallback(() => setDrawer(null), []);
  const id = origin?.profile_id;
  const key = (id || "directory") + version;
  useEffect(() => {
    let active = true;
    inboundApi<{data: Person[]}>({ action: "work_matches", profile_id: id })
      .then(({ data }) => { if (active) setResult({ key, rows: data }); })
      .catch(e => { if (active) setResult({ key, rows: [], error: e.message }); });
    return () => { active = false; };
  }, [id, key]);
  const rows = result?.key === key ? result.rows : [];
  const [candidateSearch, setCandidateSearch] = useState("");
  const opposite = role === "employee" ? "Employers" : "Employees";
  return <div className="space-y-5">
    <h1 className="text-2xl font-semibold">Matches</h1>
    {origin ? <>
      <button className="text-teal-700 text-sm font-medium" onClick={() => setOrigin(null)}>← Back to {labels[role]}</button>
      <Requirements person={origin} open={() => setDrawer(origin.profile_id)}/>
      <h2 className="text-lg font-semibold">{opposite}</h2>
    </> : <div className="flex flex-wrap gap-2">
      {(["employee", "employer"] as const).map(r => <button key={r} aria-pressed={role === r}
        className={"rounded-lg px-4 py-2 text-sm font-medium " + (role === r ? "bg-teal-800 text-white" : "panel")}
        onClick={() => { setRole(r); setDirectorySearch(""); }}>{labels[r]} · {rows.filter(p => p.caller_type === r).length}</button>)}
    </div>}
    {result?.key !== key ? <p role="status">Loading profiles…</p> : result.error ?
      <p role="alert">{result.error} <button className="underline" onClick={() => refresh(v => v + 1)}>Retry</button></p> :
      <Profiles key={id || role} rows={origin ? rows : rows.filter(p => p.caller_type === role)} origin={origin}
        search={origin ? candidateSearch : directorySearch} setSearch={origin ? setCandidateSearch : setDirectorySearch}
        open={p => { if (origin) setDrawer(p.profile_id); else { setCandidateSearch(""); setOrigin(p); } }}/>}
    <ProfileDrawer id={drawer} onClose={close} request={request} compactDetails
      onProfileChange={() => { setOrigin(null); refresh(v => v + 1); }}/>
  </div>;
}
