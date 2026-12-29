"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import WorkCards from "@/components/WorkCards";
import MatchAnalysis from "./MatchAnalysis";
import TopOneBatch from "@/components/TopOneBatch";
import CampaignExport, { FirstMatchExport } from "@/components/CampaignExport";
import { hindi } from "@/lib/workHindi";
import { messageJob } from "@/lib/matchMessage";
import { publicRole } from "@/lib/publicRole";
import ProfileDrawer from "@/components/ProfileDrawer";
import WhatsAppTemplateSend from "@/components/WhatsAppTemplateSend";
import { inboundApi } from "@/lib/inbound";
import type { api } from "@/lib/api";

type Role = "employee" | "employer";
type Terms = { skills: string[]; locations: string[]; wage: number | null; period: string | null;
  minimum?: number; maximum?: number; team?: boolean; details?: Record<string, string> };
export type Person = {
  profile_id: string; name: string | null; phone_suffix: string; caller_type: Role;
  terms: Terms | null;
  eligible?: boolean; match_percent?: number;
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

function personLabel(p: Person) {
  return (p.name || (p.caller_type === "employee" ? "Worker" : "Employer")) + " · •••• " + p.phone_suffix;
}

function sharedItem(p: Person) {
  return p.caller_type === "employee" ? "Worker profile" : "Job details";
}

function SelectionBar({ people, origin, choices, only, toggle, clear, remove }: {
  choices: Person[];
  people: Person[]; origin: Person | null; only: boolean; toggle: () => void;
  clear: () => void; remove: (id: string) => void;
}) {
  const [target, setTarget] = useState<Person | null>(null);
  const [review, setReview] = useState(false);
  const [direction, setReverse] = useState(false);
  const sendToOne = !!origin || direction;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<{openingKey?:string; phone: string; person: Person; owner: Person; recipient: Person} | null>(null);
  const counterpart = origin || target;
  const role = people[0].caller_type;
  async function prepare(person: Person) {
    if (!counterpart) return;
    const recipient = sendToOne ? counterpart : person;
    const owner = sendToOne ? person : counterpart;
    setBusy(true);
    setError("");
    try {
      const data = await inboundApi<{profile: {phone_number: string}}>({ action: "detail", scope: "people", profile_id: recipient.profile_id });
      const phone = data.profile?.phone_number;
      if (!phone || !recipient.phone_suffix || !phone.replace(/\D/g, "").endsWith(recipient.phone_suffix)) {
        throw new Error("Cannot verify this recipient’s phone number. Review their profile first.");
      }
      if (recipient.caller_type === "employee" && (owner.options?.length ?? 0) > 1) {
        const pair = await inboundApi<{opening_key:string; terms:Terms; preference:Terms|null}>({
          action:"work_matches", profile_id:owner.profile_id, opening_for_worker:recipient.profile_id,
        });
        if (!pair.opening_key || !pair.terms) throw new Error("Could not verify the matched opening. Refresh Matches.");
        setDraft({ phone, person, openingKey:pair.opening_key,
          owner:{...owner,terms:pair.terms,options:[pair.terms]}, recipient:{...recipient,terms:pair.preference} });
      } else setDraft({ phone, owner, person, recipient });
    } catch (e) { setError(e instanceof Error ? e.message : "Could not prepare message."); }
    finally { setBusy(false); }
  }
  function defaults(recipient: Person, owner: Person) {
    const job = recipient.caller_type === "employer" ? recipient : owner;
    const worker = recipient.caller_type === "employee" ? recipient : owner;
    const terms = !origin && (job.options?.length ?? 0) > 1 ? null : job.terms;
    const [skill,city,wage] = terms ? messageJob(terms) : ["","",""];
    const preference = [worker.terms, ...(worker.options ?? [])].find(option => option?.skills.some(work =>
      terms?.skills.some(jobSkill => hindi(work) === hindi(jobSkill) ||
        (hindi(work) === "डिलीवरी" && hindi(jobSkill) === "डिलीवरी का काम"))
    )) ?? worker.terms;
    return recipient.caller_type === "employee"
      ? [publicRole.employee, preference?.locations.map(hindi).join(", ") || "", preference?.skills.map(hindi).join(", ") || "", skill, city, wage, publicRole.employer]
      : [publicRole.employer, skill, terms?.details?.Workers || "", city, "1"];
  }
  return <section className="sticky top-2 z-10 rounded-xl border border-teal-200 bg-white p-3 shadow-md">
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <strong className="text-teal-900">{people.length} selected {origin && (role === "employee" ? "worker" : "employer") + (people.length === 1 ? "" : "s")}{origin && " for " + personLabel(origin)}</strong>
      <button aria-pressed={only} onClick={toggle} disabled={busy}>{only ? "Show all" : "Show selected"}</button>
      <button className="muted" onClick={clear} disabled={busy}>Clear</button>
      <button className="ml-auto rounded-lg bg-teal-800 px-4 py-2 font-semibold text-white" disabled={busy}
        onClick={() => { setReview(!review); setError(""); }}>{review ? "Close review" : "Prepare WhatsApp messages"}</button>
    </div>
    {review && <div className="mt-3 space-y-3 border-t border-stone-200 pt-3 text-sm">
      {!origin && <label className="block">Choose one {role === "employee" ? "employer" : "worker"} to pair with your selection. Then choose who receives the messages.
        <select className="field mt-1 block w-full" disabled={busy} value={target?.profile_id || ""}
          onChange={e => setTarget(choices.find(p => p.profile_id === e.target.value) || null)}>
          <option value="">Select a profile</option>
          {choices.map(p => <option key={p.profile_id} value={p.profile_id}>{p.name || "Unnamed"} · {p.phone_suffix} · {value(p,"skills")} {value(p,"locations")}</option>)}
        </select>
      </label>}
      {counterpart && <>
        {!origin && <fieldset disabled={busy}>
          <legend className="mb-2 font-semibold">Who should receive the WhatsApp messages?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {[false, true].map(toOne => {
              const recipient = toOne ? counterpart : people[0];
              const many = !toOne && people.length > 1;
              const worker = recipient.caller_type === "employee";
              return <label key={String(toOne)} className={"flex items-start gap-2 cursor-pointer rounded-lg border p-3 " +
                (sendToOne === toOne ? "border-teal-600 bg-teal-50" : "border-stone-200")}>
                <input type="radio" name="whatsapp-direction" checked={sendToOne === toOne}
                  className="mt-1 accent-teal-700" onChange={() => setReverse(toOne)}/>
                <span className="min-w-0 break-words">
                  <strong className="block">{many ? people.length + " selected " + (worker ? "workers" : "employers") : personLabel(recipient)}</strong>
                  {worker ? "Send job details to " : "Send worker profiles to "}{many ? "each selected " : "this "}{worker ? "worker" : "employer"}.
                </span>
              </label>;
            })}
          </div>
        </fieldset>}
        <CampaignExport key={counterpart.profile_id+String(sendToOne)+people.map(p=>p.profile_id).join()}
          busy={busy} setBusy={setBusy} role={(sendToOne ? counterpart : people[0]).caller_type==="employee"?"worker":"employer"}
          pairs={people.map(p=>({
            worker:(p.caller_type==="employee"?p:counterpart).profile_id,
            employer:(p.caller_type==="employer"?p:counterpart).profile_id,
            suffix:(sendToOne?counterpart:p).phone_suffix,
          }))}/>
        <p className="text-sm text-stone-700" role="status">
          {people.length === 1 ? "Review the message below." : sendToOne
            ? "The same person will receive a separate message for each selection."
            : "Each selected person will receive their own message."}{" "}
          Review and send each message individually. Opening a preview sends nothing.
        </p>
        <div className="max-h-[28vh] overflow-auto divide-y divide-stone-100">{people.map(p =>
          <div key={p.profile_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0 break-words">
              <div><span className="muted">To </span><strong>{personLabel(sendToOne ? counterpart : p)}</strong></div>
              <div>Sharing · {sharedItem(sendToOne ? p : counterpart)} · {personLabel(sendToOne ? p : counterpart)}</div>
            </div>
            <button className="btn btn-ghost shrink-0" disabled={busy} onClick={() => void prepare(p)}>Preview message</button>
          </div>)}</div>
      </>}
      {busy && <p role="status">Loading profile details…</p>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </div>}
    {draft && <WhatsAppTemplateSend key={draft.person.profile_id} profileId={draft.owner.profile_id}
      profileName={personLabel(draft.owner)}
      onClose={() => setDraft(null)} match={{
        openingKey: draft.openingKey, phone: draft.phone, recipientId: draft.recipient.profile_id, role: draft.recipient.caller_type,
        recipientLabel: personLabel(draft.recipient),
        fields: defaults(draft.recipient, draft.owner), remaining: people.length - 1,
        onQueued: (advance) => {
          const next = people.find(p => p.profile_id !== draft.person.profile_id);
          remove(draft.person.profile_id);
          setDraft(null);
          if (advance && next) void prepare(next);
        },
      }}/>}
  </section>;
}

function Profiles({ rows, origin, choices, search, setSearch, open }: {
  choices: Person[];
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
  // Preserve the backend's ranking for ties and leave the directory in its original order.
  const ordered = origin ? visible.sort((a, b) =>
    Number(b.eligible === true) - Number(a.eligible === true) ||
    (b.match_percent ?? -1) - (a.match_percent ?? -1)
  ) : visible;
  const top = origin ? ordered.slice(0, 3).filter(p => p.eligible === true) : [];
  const reset = () => { setOnly(false); setFilters([]); setSearch(""); };
  const selectedPeople = rows.filter(p => selected.has(p.profile_id));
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
      {!!top.length && !only && <button className="btn btn-ghost" onClick={() => setSelected(new Set(top.map(p => p.profile_id)))}>
        Select top {top.length}
      </button>}
      {filters.map(k => <button key={k} className={"px-2 py-1 rounded-full " + colors[k]} onClick={() => toggle(k)}>{label(k)} ×</button>)}
    </div>
    {selectedPeople.length > 0 && <SelectionBar choices={choices} people={selectedPeople} origin={origin}
      only={only} toggle={() => setOnly(!only)} clear={clear} remove={id => {
        const next = new Set(selected);
        next.delete(id);
        setSelected(next);
        if (!next.size) setOnly(false);
      }}/>}
    {origin && visible.length > 0 &&
      <p className="text-sm muted">Best matches first. Recommendations require 80% or more and compatible requirements.
        {!top.length && " No visible profiles qualify. You can still review them manually."}</p>}
    {!ordered.length ? <div className="panel p-6 text-center text-sm">No profiles found. {rows.length > 0 && <button onClick={reset} className="underline text-teal-800">Reset filters</button>}</div> :
      <div className="panel overflow-hidden divide-y divide-stone-100">
        {ordered.map((p, i) => {
          const checked = selected.has(p.profile_id);
          const tags = fields.filter(k => matches(p, k));
          return <div key={p.profile_id}>
            {top.length > 0 && (i === 0 || i === top.length) && <h3 className="px-4 py-2 bg-stone-50 text-xs font-semibold text-stone-600">{i ? "Other profiles" : "Top " + top.length + (top.length === 1 ? " recommendation" : " recommendations")}</h3>}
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
                {origin && p.match_percent != null && <span className="text-xs">{p.match_percent}%{!p.eligible && " · Review only"}</span>}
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
  const [result, setResult] = useState<{ key: string; owner?: string; rows: Person[]; error?: string; snapshot?: string }>();
  const close = useCallback(() => setDrawer(null), []);
  const id = origin?.profile_id;
  const key = (id || "directory") + version;
  useEffect(() => {
    let active = true;
    inboundApi<{data: Person[]; origin?: Person; snapshot?: string}>({ action: "work_matches", profile_id: id })
      .then(({ data, origin: latest, snapshot }) => {
        if (!active) return;
        if (latest && latest.profile_id === id) setOrigin(latest);
        setResult({ key, owner: id, rows: data, snapshot });
      })
      .catch(e => { if (active) setResult({ key, owner: id, rows: [], error: e.message }); });
    return () => { active = false; };
  }, [id, key]);
  // Keep the selection mounted while the same owner's rankings refresh.
  const visibleResult = result?.key === key || (id && result?.owner === id && !result.error) ? result : undefined;
  const rows = visibleResult?.rows ?? [];
  const [candidateSearch, setCandidateSearch] = useState("");
  const opposite = role === "employee" ? "Employers" : "Employees";
  return <div className="space-y-5">
    <h1 className="text-2xl font-semibold">Matches</h1>
    {visibleResult?.snapshot && <p className="text-sm muted">Matches updated {new Date(visibleResult.snapshot).toLocaleString()}</p>}
    {!origin && rows.length > 0 && <MatchAnalysis rows={rows} snapshot={visibleResult?.snapshot} />}
    {origin ? <>
      <button className="text-teal-700 text-sm font-medium" onClick={() => setOrigin(null)}>← Back to {labels[role]}</button>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-3">
          <Requirements person={origin} open={() => setDrawer(origin.profile_id)}/>
        </div>
        <aside className="panel space-y-3 p-4 text-sm">
          <h2 className="font-semibold text-teal-900">WhatsApp recipient</h2>
          <strong className="block">{personLabel(origin)}</strong>
          <p>Select {origin.caller_type === "employee" ? "employers" : "workers"} below. Each selected {origin.caller_type === "employee" ? "job" : "worker profile"} goes to this recipient in a separate message.</p>
          <p className="muted">Review each card before sending.</p>
          <details>
            <summary className="cursor-pointer text-teal-800">View recipient profile card (not sent)</summary>
            <WorkCards key={origin.profile_id} profileId={origin.profile_id} onDetailsChange={() => refresh(v => v + 1)} />
          </details>
        </aside>
      </div>
      <h2 className="text-lg font-semibold">{opposite}</h2>
    </> : <div className="flex flex-wrap gap-2">
      {(["employee", "employer"] as const).map(r => <button key={r} aria-pressed={role === r}
        className={"rounded-lg px-4 py-2 text-sm font-medium " + (role === r ? "bg-teal-800 text-white" : "panel")}
        onClick={() => { setRole(r); setDirectorySearch(""); }}>{labels[r]} · {rows.filter(p => p.caller_type === r).length}</button>)}
      <FirstMatchExport key={role} role={role==="employee"?"worker":"employer"}/>
      {role === "employee" && <TopOneBatch/>}
    </div>}
    {!visibleResult ? <p role="status">Loading profiles…</p> : visibleResult.error ?
      <p role="alert">{visibleResult.error} <button className="underline" onClick={() => refresh(v => v + 1)}>Retry</button></p> :
      <Profiles key={id || role} rows={origin ? rows : rows.filter(p => p.caller_type === role)} origin={origin}
        choices={origin ? [] : rows.filter(p => p.caller_type !== role)}
        search={origin ? candidateSearch : directorySearch} setSearch={origin ? setCandidateSearch : setDirectorySearch}
        open={p => { if (origin) setDrawer(p.profile_id); else { setCandidateSearch(""); setOrigin(p); } }}/>}
    <ProfileDrawer id={drawer} onClose={close} request={request} compactDetails
      onProfileChange={() => { setOrigin(null); refresh(v => v + 1); }}/>
  </div>;
}
