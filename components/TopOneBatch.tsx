"use client";

import { useRef, useState } from "react";
import CampaignExport from "./CampaignExport";
import { inboundApi } from "@/lib/inbound";
import { publicRole } from "@/lib/publicRole";
import { hindi } from "@/lib/workHindi";
import { messageJob, missingWorkerCity, missingWorkerSkill } from "@/lib/matchMessage";
import { renderWorkCard, type CardFacts } from "@/lib/workCard";

type Pair = {
  profile_id:string; name:string; phone_suffix:string; owner:string; employer:string;
  key:string; facts:CardFacts; skills:string; city:string; eligible:boolean; strength:string;
  skip?:string; match_id?:string;
};
const enquiry = "job_enquiry_status_update";
async function request(url:string, init?:RequestInit) {
  const response=await fetch(url,{cache:"no-store",...init});
  const body=await response.json();
  if(!response.ok || body.success===false) throw new Error(body.error || "Request failed");
  return body;
}

async function saveCard(pair:Pair) {
  const cards=await request("/api/whatsapp-job-card?generated=1&profile="+encodeURIComponent(pair.owner));
  if(!cards.enabled || !cards.available[pair.key]) throw new Error("Card unavailable or updated");
  const existing=cards.history.find((c:{generated_key:string})=>c.generated_key===pair.key);
  if(existing) return existing.id;
  const form=new FormData();
  form.set("profile_id",pair.owner);
  form.set("generated_key",pair.key);
  form.set("image",await renderWorkCard(pair.facts),"profile.jpg");
  return (await request("/api/whatsapp-job-card",{method:"POST",body:form})).job_card.id;
}

async function send(pair:Pair, card:string, callback:boolean, template:string) {
  const id=pair.profile_id;
  const {profile}=await inboundApi<{profile:{phone_number:string}}>({action:"detail",scope:"people",profile_id:id});
  const phone=profile.phone_number;
  if(!phone || !pair.phone_suffix || !phone.replace(/\D/g,"").endsWith(pair.phone_suffix)) throw new Error("Verify phone");
  const fields=[publicRole.employee,hindi(pair.city || "") || missingWorkerCity,hindi(pair.skills || "") || missingWorkerSkill,
    ...messageJob(pair.facts),publicRole.employer];
  const payload={
    bulk_match_id:pair.match_id, profile_id:pair.owner, recipient_profile_id:id,
    phone, template_name:template, job_card_id:card, recipient_opted_in:true,
    variables:template===enquiry?{}:Object.fromEntries(fields.map((v,i)=>[String(i+1),v])),
    callback:callback?{recipient_role:"worker",other_profile_id:id,request_id:crypto.randomUUID()}:undefined,
  };
  try {
    const response=await fetch("/api/whatsapp-template",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const result=await response.json();
    if(result.duplicate) return "Already queued or pending";
    if(response.ok && result.status==="queued" && result.message_id) return "Queued";
    if(result.uncertain===false || (response.status<500 && !result.uncertain)) return result.error || "Rejected";
  } catch { /* Never retry an ambiguous send. */ }
  return "Unconfirmed — check WhatsApp";
}

export default function TopOneBatch(){
  const [template,setTemplate]=useState("worker_job_match");
  const dialog=useRef<HTMLDialogElement>(null);
  const stop=useRef(false);
  const [rows,setRows]=useState<Pair[]>([]);
  const [selected,setSelected]=useState(new Set<string>());
  const [consent,setConsent]=useState(false);
  const [busy,setBusy]=useState(false);
  const [started,setStarted]=useState(false);
  const [status,setStatus]=useState<Record<string,string>>({});
  const [note,setNote]=useState("");
  const chosen=rows.filter(p=>selected.has(p.profile_id) && !p.skip);
  const locked=busy || started;
  function choose(ids:string[]){setSelected(new Set(ids));setConsent(false);}
  async function review(){
    dialog.current?.showModal();
    setBusy(true);setStarted(false);setStatus({});choose([]);setRows([]);setNote("Checking recommendations…");
    try{
      const plan=await inboundApi<{data:Pair[]}>({action:"work_matches",top_one:true});
      if(!Array.isArray(plan.data) || plan.data.some(p=>!p.skip && !p.key)) throw new Error("Update the backend before using bulk matches.");
      setRows(plan.data);setNote("");
    }catch(e){setNote(e instanceof Error?e.message:"Unable to load matches");}
    finally{setBusy(false);}
  }
  async function run(){
    if(!consent || !chosen.length || locked)return;
    stop.current=false;setBusy(true);setStarted(true);setNote("Validating matches…");
    const cards=new Map<string,string>();
    try{
      const {template:t}=await request("/api/whatsapp-template?name="+template);
      if(t?.header_type!=="IMAGE" || t.fields?.join(",")!==(template===enquiry?"":"1,2,3,4,5,6,7") || (template===enquiry&&!t.callback_button)) throw new Error("Check the approved WhatsApp template.");
      if(stop.current){setNote("Stopped");return;}
      const confirmed=await inboundApi<{data:Pair[]}>({action:"work_matches",top_one:true,
        confirm_pairs:Object.fromEntries(chosen.map(p=>[p.profile_id,p.key]))});
      if(confirmed.data.length!==chosen.length || confirmed.data.some(p=>!p.match_id || !chosen.some(c=>
        c.profile_id===p.profile_id && c.key===p.key && c.owner===p.owner && c.phone_suffix===p.phone_suffix &&
        c.skills===p.skills && c.city===p.city))) throw new Error("Details changed. Review again before sending.");
      setNote("Matches saved. Keep this tab open while processing.");
      for(const p of confirmed.data){
        if(stop.current)break;
        const update=(text:string)=>setStatus(old=>({...old,[p.profile_id]:text}));
        try{
          update("Preparing card…");
          const card=cards.get(p.key) || await saveCard(p);
          if(!card)throw new Error("Missing card");
          cards.set(p.key,card);
          if(stop.current){update("Stopped");break;}
          update("Sending…");
          const result=await send(p,card,!!t.callback_button,template);
          update(result);
          if(result.startsWith("Unconfirmed")){stop.current=true;break;}
        }catch(e){update(e instanceof Error?e.message:"Failed");}
      }
      setNote(stop.current?"Stopped. Check the results before continuing.":"Batch complete. Review the results below.");
    }catch(e){setNote(e instanceof Error?e.message:"Batch interrupted");}
    finally{setBusy(false);}
  }
  return <>
    <button className="btn btn-primary ml-auto" onClick={review}>Review top 1 for all employees</button>
    <dialog ref={dialog} onCancel={e=>{if(busy)e.preventDefault();}} className="m-auto w-[95vw] max-w-5xl rounded-xl p-5 backdrop:bg-black/40">
      <div className="flex justify-between items-center"><h2 className="text-lg font-semibold">One job per employee</h2>
        <button disabled={busy} className="btn btn-ghost" onClick={()=>dialog.current?.close()}>Close</button></div>
      <p className="text-sm my-3">All employees, regardless of filters. Each selected employee receives only their first recommended employer’s job card.</p>
      <label className="block text-sm mb-3">Employee template
        <select className="field ml-2" value={template} disabled={locked} onChange={e=>{setTemplate(e.target.value);setConsent(false);}}>
          <option value="worker_job_match">Job match · job details and image</option>
          <option value={enquiry}>Job enquiry · employer requested a call</option>
        </select>
      </label>
      <div className="flex gap-3 flex-wrap items-center text-sm">
        <button className="btn btn-ghost" disabled={locked} onClick={()=>choose(rows.filter(p=>!p.skip && p.eligible).map(p=>p.profile_id))}>Select eligible</button>
        <button disabled={locked} onClick={()=>choose([])}>Clear</button>
        <span>{chosen.length} selected · {rows.filter(p=>p.skip).length} skipped · {Object.values(status).filter(s=>s==="Queued").length} queued</span>
      </div>
      <div className="max-h-[45vh] overflow-auto my-3"><table className="tbl w-full text-left">
        <thead className="sticky top-0 bg-white"><tr><th>Employee</th><th>First employer</th><th>Job</th><th>Review / result</th></tr></thead>
        <tbody>{rows.map(p=><tr key={p.profile_id}>
          <td><label><input type="checkbox" disabled={locked||!!p.skip} checked={selected.has(p.profile_id)}
            onChange={e=>choose(e.target.checked?[...selected,p.profile_id]:[...selected].filter(id=>id!==p.profile_id))}/> {p.name||"Employee"} · {p.phone_suffix}</label>
            <div className="text-xs muted">{hindi(p.skills || "")} {p.facts && (hindi(p.city || "") || missingWorkerCity)}</div></td>
          <td>{p.employer||"—"}</td><td>{p.facts && messageJob(p.facts).join(" · ")}</td>
          <td className={!p.eligible?"text-amber-800":""}>{status[p.profile_id]||p.skip||p.strength}</td>
        </tr>)}</tbody></table></div>
      {!started && template==="worker_job_match" && chosen.length>0 &&
        <CampaignExport role="worker" busy={busy} setBusy={setBusy}
          pairs={chosen.map(p=>({worker:p.profile_id,employer:p.owner,opening:p.key,suffix:p.phone_suffix}))}/>}
      <p role="status" className="text-sm my-2">{note}</p>
      <label className="block text-sm mb-3"><input type="checkbox" disabled={locked||!chosen.length} checked={consent} onChange={e=>setConsent(e.target.checked)}/> I reviewed these matches and confirmed WhatsApp opt-in for every selected employee.{template===enquiry && " I confirmed each employer requested a call."}</label>
      {busy && started?<button className="btn btn-ghost" onClick={()=>{stop.current=true;setNote("Stopping after the current operation…");}}>Stop batch</button>:
        <button className="btn btn-primary" disabled={locked||!consent||!chosen.length} onClick={run}>Save matches and send to {chosen.length} employees</button>}
    </dialog>
  </>;
}
