"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { lapi, capi, CampaignApiError } from "@/lib/campaigns";
import { nf } from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any */
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const STEPS = ["Contacts", "Preview", "Agent & schedule"];
const IST = "+05:30";   // the schedule is in India time; datetime-local has no zone, so we say it explicitly

// First CSV record only (the backend does the real parse). Enough to offer the column names.
function csvHeader(text: string): string[] {
  const out: string[] = []; let cur = "", q = false;
  for (const ch of text.replace(/^﻿/, "")) {
    if (q) { if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ",") { out.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r") break;
    else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim()).filter(Boolean);
}

function Wizard() {
  const router = useRouter();
  const draft = useSearchParams().get("draft");
  const [step, setStep] = useState(draft ? 2 : 0);
  const [error, setError] = useState<{ message: string; details: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const fail = (e: unknown) => setError({ message: e instanceof Error ? e.message : "Something went wrong", details: e instanceof CampaignApiError ? e.details : [] });

  // step 1
  const [name, setName] = useState(""), [role, setRole] = useState("worker");
  const [file, setFile] = useState<File | null>(null), [headers, setHeaders] = useState<string[]>([]);
  const [phoneCol, setPhoneCol] = useState(""), [nameCol, setNameCol] = useState("");
  const [vars, setVars] = useState<{ variable: string; column: string }[]>([{ variable: "", column: "" }]);
  // step 2
  const [preview, setPreview] = useState<any>(null);
  const [campaignId, setCampaignId] = useState(draft || "");
  const [contacts, setContacts] = useState(0);
  // step 3: agent
  const [experiments, setExperiments] = useState<any[]>([]);
  const [prefillId, setPrefillId] = useState("");
  const [lines, setLines] = useState<any[]>([]);
  const [lineId, setLineId] = useState("");
  const [agent, setAgent] = useState({ agent_id: "", app_version: "", agent_name: "", prompt_snapshot: "", exp_name: "", exp_id: "" });
  // step 3: schedule and retries (defaults = the settings of the last campaign that was run)
  const [start, setStart] = useState(""), [end, setEnd] = useState("");
  const [days, setDays] = useState<string[]>(DAYS);
  const [from, setFrom] = useState("09:00"), [to, setTo] = useState("23:59");
  const [rate, setRate] = useState("0.1");
  const [retries, setRetries] = useState("2"), [interval, setIntervalMin] = useState("15");
  const [on, setOn] = useState({ busy: true, failed: true, no_answer: true, short: false, provider: true, internal: true });
  const [shortSecs, setShortSecs] = useState("30");

  useEffect(() => { api({ action: "experiments" }).then((j) => setExperiments(j.experiments || [])).catch(() => {}); }, []);
  useEffect(() => { lapi().then((j) => setLines((j.lines || []).filter((l: any) => l.active))).catch(fail); }, []);
  useEffect(() => {
    if (!draft) return;
    capi(`/${draft}`).then((j) => { setName(j.campaign.name); setRole(j.campaign.role); setContacts(j.contacts?.contacts || 0); if (j.campaign.line_id) setLineId(j.campaign.line_id); }).catch(fail);
  }, [draft]);

  const pickFile = async (f: File | null) => {
    setFile(f); setError(null);
    if (!f) { setHeaders([]); return; }
    const h = csvHeader(await f.slice(0, 65536).text());
    setHeaders(h);
    setPhoneCol(h.find((x) => /phone|mobile|number/i.test(x)) || h[0] || "");
    setNameCol(""); setVars([{ variable: "", column: "" }]);
    if (!name) setName(f.name.replace(/\.csv$/i, ""));
  };
  const setVar = (i: number, k: "variable" | "column", v: string) => setVars(vars.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  const importCsv = async () => {
    const used = vars.filter((v) => v.variable.trim() || v.column);
    if (used.some((v) => !v.variable.trim() || !v.column)) return setError({ message: "Each variable row needs both an agent variable name and a CSV column.", details: [] });
    if (new Set(used.map((v) => v.variable.trim())).size !== used.length) return setError({ message: "An agent variable is mapped twice.", details: [] });
    const form = new FormData();
    form.set("file", file!); form.set("name", name.trim()); form.set("phone_column", phoneCol); form.set("role", role);
    form.set("variable_map", JSON.stringify(Object.fromEntries(used.map((v) => [v.variable.trim(), v.column]))));
    if (nameCol) form.set("name_column", nameCol);
    setBusy(true); setError(null);
    try { const j = await capi("/import", { method: "POST", form }); setPreview(j); setCampaignId(j.campaign_id); setContacts(j.valid); setStep(1); }
    catch (e) { fail(e); }
    setBusy(false);
  };

  const prefill = async (id: string) => {
    setPrefillId(id);
    const e = experiments.find((x) => x.id === id);
    if (!e) return;
    setAgent((a) => ({ ...a, agent_id: e.sarvam_app_id || "", app_version: e.app_version ? String(e.app_version) : "", agent_name: e.agent_name || "", exp_name: e.name || "" }));
    try { const j = await api({ action: "prompt", experiment_id: id }); setAgent((a) => ({ ...a, prompt_snapshot: j.experiment?.prompt_snapshot || "" })); } catch {}
  };

  const launch = async () => {
    const n = Number(retries);
    const en = (b: boolean) => ({ enabled: b });
    const err = { enabled: true, max_retries: 2, retry_interval_minutes: 5 };
    const body = {
      line_id: lineId, agent_id: agent.agent_id.trim(), app_version: Number(agent.app_version), agent_name: agent.agent_name.trim(), prompt_snapshot: agent.prompt_snapshot,
      experiment: { name: agent.exp_name.trim(), target_role: role, ...(agent.exp_id.trim() ? { id: agent.exp_id.trim() } : {}) },
      allowed_schedule: { allowed_start_time: from, allowed_end_time: to, allowed_days: DAYS.filter((d) => days.includes(d)), timezone: "Asia/Kolkata" },
      retry_config: {
        max_retries: n, retry_interval_minutes: Array(n > 0 ? n : 0).fill(Number(interval)),
        retry_on: { busy: en(on.busy), failed: en(on.failed), no_answer: en(on.no_answer), ...(on.short ? { short_duration: { enabled: true, threshold_seconds: Number(shortSecs) } } : {}), ...(on.provider ? { provider_error: err } : {}), ...(on.internal ? { internal_error: err } : {}) },
      },
      attempts_per_second: Number(rate), start_timestamp: `${start}:00${IST}`, end_timestamp: `${end}:00${IST}`,
    };
    if (!confirm(`Start dialling ${nf(contacts)} contacts with ${agent.agent_name} (version ${agent.app_version}) on ${lines.find((l) => l.id === lineId)?.label} from ${start.replace("T", " ")} IST?`)) return;
    setBusy(true); setError(null);
    try { await capi(`/${campaignId}/launch`, { method: "POST", json: body }); router.push(`/campaigns/${campaignId}`); }
    catch (e) { fail(e); }
    setBusy(false);
  };

  const ready1 = !!file && !!name.trim() && !!phoneCol;
  const ready3 = lineId && agent.agent_id.trim() && Number(agent.app_version) >= 1 && agent.agent_name.trim() && agent.prompt_snapshot.trim() && agent.exp_name.trim() && days.length && start && end;
  const L = (label: string, child: React.ReactNode, cls = "") => <label className={cls}><span className="label block mb-1">{label}</span>{child}</label>;

  return (
    <div className="space-y-6 max-w-4xl">
      <section>
        <Link href="/campaigns" className="text-xs muted hover:text-[var(--ink)]">← Campaigns</Link>
        <h1 className="text-xl font-semibold tracking-tight mt-1">{draft ? `Launch: ${name || "draft"}` : "New campaign"}</h1>
        <ol className="flex gap-2 mt-3 text-xs">{STEPS.map((s, i) => <li key={s} className={`chip ${i === step ? "bg-[var(--ink)] text-white" : i < step ? "bg-emerald-50 text-emerald-800" : "bg-stone-100 text-stone-600"}`}>{i + 1}. {s}</li>)}</ol>
      </section>

      {error && <div className="panel p-3 text-sm text-rose-700"><p>{error.message}</p>{!!error.details.length && <ul className="list-disc ml-5 mt-1 text-xs">{error.details.map((d) => <li key={d}>{d}</li>)}</ul>}</div>}

      {step === 0 && (
        <section className="panel p-5 space-y-4">
          <div className="grid md:grid-cols-3 gap-3">
            {L("Campaign name", <input className="field w-full" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bihar leads, week 2" />, "md:col-span-2")}
            {L("Who is being called", <select className="field w-full" value={role} onChange={(e) => setRole(e.target.value)}><option value="worker">Workers</option><option value="contractor">Contractors</option><option value="unknown">Unknown</option></select>)}
          </div>
          {L("Contact list (CSV with a header row)", <input type="file" accept=".csv,text/csv" className="field w-full" onChange={(e) => pickFile(e.target.files?.[0] || null)} />)}
          {!!headers.length && (<>
            <div className="grid md:grid-cols-2 gap-3">
              {L("Phone number column", <select className="field w-full" value={phoneCol} onChange={(e) => setPhoneCol(e.target.value)}>{headers.map((h) => <option key={h}>{h}</option>)}</select>)}
              {L("Name column (optional, only fills missing names)", <select className="field w-full" value={nameCol} onChange={(e) => setNameCol(e.target.value)}><option value="">None</option>{headers.map((h) => <option key={h}>{h}</option>)}</select>)}
            </div>
            <div>
              <p className="label mb-1">Values the agent receives on each call</p>
              <p className="text-xs muted mb-2">Type the agent&apos;s variable name exactly as it is in Sarvam (e.g. worker_mobile). A name the agent does not have is not rejected: the call simply gets an empty value. At launch the backend also fills <span className="mono">worker_mobile</span>, <span className="mono">worker_name</span> and <span className="mono">last_call_summary</span> from past calls, unless you map them here.</p>
              <div className="space-y-2">{vars.map((v, i) => (
                <div key={i} className="flex gap-2">
                  <input className="field flex-1 mono" placeholder="agent variable" value={v.variable} onChange={(e) => setVar(i, "variable", e.target.value)} />
                  <span className="muted self-center">←</span>
                  <select className="field flex-1" value={v.column} onChange={(e) => setVar(i, "column", e.target.value)}><option value="">CSV column…</option>{headers.map((h) => <option key={h}>{h}</option>)}</select>
                  <button className="btn btn-ghost" onClick={() => setVars(vars.filter((_, j) => j !== i))} aria-label="Remove">✕</button>
                </div>))}</div>
              <button className="btn btn-ghost mt-2" onClick={() => setVars([...vars, { variable: "", column: "" }])}>+ Add value</button>
            </div>
          </>)}
          <div className="flex justify-end"><button className="btn btn-primary" disabled={!ready1 || busy} onClick={importCsv}>{busy ? "Checking file…" : "Check contacts →"}</button></div>
        </section>
      )}

      {step === 1 && preview && (
        <section className="space-y-4">
          <div className="stats cols-4">
            <div><p className="label">Rows in file</p><p className="text-2xl font-semibold tnum mt-1">{nf(preview.total_rows)}</p></div>
            <div><p className="label">Ready to call</p><p className="text-2xl font-semibold tnum mt-1 text-emerald-800">{nf(preview.valid)}</p></div>
            <div><p className="label">Invalid numbers</p><p className="text-2xl font-semibold tnum mt-1">{nf(preview.invalid_count)}</p></div>
            <div><p className="label">Duplicates dropped</p><p className="text-2xl font-semibold tnum mt-1">{nf(preview.duplicate_count)}</p></div>
          </div>
          <p className="text-xs muted">{nf(preview.new_profiles)} new people were added to your profiles. Nothing has been sent to Sarvam yet, and the list is saved as a draft.</p>
          {!!preview.sample?.length && <div className="panel p-4"><p className="label mb-2">First contacts, from your CSV (past-call details are added at launch)</p>{preview.sample.map((s: any) => <p key={s.phone} className="mono">{s.phone} {JSON.stringify(s.app_variables)}</p>)}</div>}
          {!!preview.invalid?.length && <div className="panel p-4"><p className="label mb-2">Skipped: not a valid Indian number{preview.invalid_count > preview.invalid.length ? ` (first ${preview.invalid.length})` : ""}</p><div className="max-h-48 overflow-auto">{preview.invalid.map((r: any) => <p key={r.row} className="text-xs">Row {r.row}: <span className="mono">{r.value || "(empty)"}</span></p>)}</div></div>}
          <div className="flex justify-between"><button className="btn btn-ghost" onClick={() => { setStep(0); setPreview(null); }}>← Back (the draft stays in the list)</button><button className="btn btn-primary" onClick={() => setStep(2)}>Choose agent & schedule →</button></div>
        </section>
      )}

      {step === 2 && (
        <section className="space-y-5">
          <div className="panel p-5 space-y-4">
            <div><h2 className="font-bold text-sm">Agent</h2><p className="text-xs muted mt-1">Copy from an earlier experiment, then change what differs. Sarvam does not give us the agent list, so these four are entered here.</p></div>
            {L("Copy from an earlier experiment", <select className="field w-full" value={prefillId} onChange={(e) => prefill(e.target.value)}><option value="">Start blank</option>{experiments.map((e) => <option key={e.id} value={e.id}>{e.id}: {e.name} (v{e.app_version ?? "?"})</option>)}</select>)}
            <div className="grid md:grid-cols-3 gap-3">
              {L("Agent id", <input className="field w-full mono" value={agent.agent_id} onChange={(e) => setAgent({ ...agent, agent_id: e.target.value })} placeholder="wage-map-7be9e754-c638" />, "md:col-span-2")}
              {L("Committed version", <input type="number" min={1} className="field w-full" value={agent.app_version} onChange={(e) => setAgent({ ...agent, app_version: e.target.value })} />)}
              {L("Agent name", <input className="field w-full mono" value={agent.agent_name} onChange={(e) => setAgent({ ...agent, agent_name: e.target.value })} placeholder="worker-outbound-agent-v9" />, "md:col-span-2")}
              {L("Experiment name", <input className="field w-full" value={agent.exp_name} onChange={(e) => setAgent({ ...agent, exp_name: e.target.value })} />)}
            </div>
            {L("Prompt snapshot (stored with the experiment so results can be compared with the exact prompt)", <textarea className="field w-full mono h-48" value={agent.prompt_snapshot} onChange={(e) => setAgent({ ...agent, prompt_snapshot: e.target.value })} />)}
            <p className="text-xs muted">If an experiment already exists for this agent and version it is updated with the prompt above and this campaign is added to it. Otherwise a new one is created. Agent name must look like <span className="mono">worker-outbound-agent-v9</span> and be unused.</p>
            <details><summary className="text-xs muted cursor-pointer">Advanced: choose the experiment id yourself</summary><div className="mt-2 max-w-xs">{L("Experiment id (optional)", <input className="field w-full mono" value={agent.exp_id} onChange={(e) => setAgent({ ...agent, exp_id: e.target.value })} placeholder="worker_outbound_v9" />)}</div></details>
          </div>

          <div className="panel p-5 space-y-3">
            <div><h2 className="font-bold text-sm">Phone line</h2><p className="text-xs muted mt-1">The number the calls come from. Add or disable lines on the Phone lines page.</p></div>
            {L("Call from", <select className="field w-full max-w-md" value={lineId} onChange={(e) => setLineId(e.target.value)}><option value="">Choose a line…</option>{lines.map((l) => <option key={l.id} value={l.id}>{l.label} ({l.caller_number})</option>)}</select>)}
            {!lines.length && <p className="text-xs text-rose-700">No active lines. <Link href="/lines" className="underline">Add one</Link> first.</p>}
          </div>

          <div className="panel p-5 space-y-4">
            <h2 className="font-bold text-sm">When to call (India time)</h2>
            <div className="grid md:grid-cols-4 gap-3">
              {L("Campaign starts", <input type="datetime-local" className="field w-full" value={start} onChange={(e) => setStart(e.target.value)} />)}
              {L("Campaign ends", <input type="datetime-local" className="field w-full" value={end} onChange={(e) => setEnd(e.target.value)} />)}
              {L("Daily from", <input type="time" className="field w-full" value={from} onChange={(e) => setFrom(e.target.value)} />)}
              {L("Daily until", <input type="time" className="field w-full" value={to} onChange={(e) => setTo(e.target.value)} />)}
            </div>
            <div className="flex flex-wrap gap-3">{DAYS.map((d) => <label key={d} className="text-xs flex items-center gap-1"><input type="checkbox" checked={days.includes(d)} onChange={(e) => setDays(e.target.checked ? [...days, d] : days.filter((x) => x !== d))} />{d.slice(0, 3)}</label>)}</div>
            <div className="grid md:grid-cols-3 gap-3">{L("Calls started per second (0.1 to 500)", <input type="number" step="0.1" min="0.1" max="500" className="field w-full" value={rate} onChange={(e) => setRate(e.target.value)} />)}</div>
            <div>
              <p className="label mb-2">Retries</p>
              <div className="grid md:grid-cols-3 gap-3">
                {L("Retries per person (0 to 20)", <input type="number" min={0} max={20} className="field w-full" value={retries} onChange={(e) => setRetries(e.target.value)} />)}
                {L("Minutes between retries (5 or more)", <input type="number" min={5} className="field w-full" value={interval} onChange={(e) => setIntervalMin(e.target.value)} disabled={Number(retries) === 0} />)}
              </div>
              <div className="flex flex-wrap gap-4 mt-3 text-xs">
                {([["busy", "Busy"], ["failed", "Failed"], ["no_answer", "No answer"], ["short", "Short call"], ["provider", "Provider error"], ["internal", "Sarvam error"]] as const).map(([k, l]) => <label key={k} className="flex items-center gap-1"><input type="checkbox" checked={on[k]} onChange={(e) => setOn({ ...on, [k]: e.target.checked })} />{l}</label>)}
                {on.short && <label className="flex items-center gap-1">shorter than <input type="number" min={1} className="field w-20" value={shortSecs} onChange={(e) => setShortSecs(e.target.value)} /> sec</label>}
              </div>
              <p className="text-xs muted mt-2">Retrying needs at least one of busy, failed, no answer or short call ticked. Provider and Sarvam errors retry twice, 5 minutes apart.</p>
            </div>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-xs muted">{nf(contacts)} contacts will be sent</span>
            <button className="btn btn-primary" disabled={!ready3 || busy} onClick={launch}>{busy ? "Launching… (large lists take a while)" : "Launch campaign"}</button>
          </div>
        </section>
      )}
    </div>
  );
}

export default function NewCampaignPage() { return <Suspense fallback={null}><Wizard /></Suspense>; }
