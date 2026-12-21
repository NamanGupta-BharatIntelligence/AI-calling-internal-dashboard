"use client";

import Image from "next/image";
import { useEffect, useEffectEvent, useState } from "react";
import { renderWorkCard, type CardFacts } from "@/lib/workCard";

type Saved = { id:string; generated_key:string; created_at:string; card_snapshot:CardFacts;
  shares: { recipient:string|null; suffix:string; status:string; sent_at:string; message_id:string|null }[] };
type Cards = { available:Record<string,CardFacts>; history:Saved[]; enabled:boolean };
export type SharedCard = {profileId:string; id:string; preview:string; facts:CardFacts};
type Props = { openingKey?:string; onDetailsChange?:()=>void; onSourceChange?:(card:SharedCard|null)=>void; profileId:string; disabled?:boolean; selectedId?:string;
  onUseCard?:(id:string,preview:string,facts:CardFacts)=>void; reset?:()=>void; recipientRole?:string };
const date=(s:string)=>new Date(s).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"});
async function read(url:string,init?:RequestInit) {
  const r=await fetch(url,{cache:"no-store",...init});
  const data=await r.json().catch(()=>null);
  if(!r.ok || !data?.success) throw new Error(data?.error || "Could not load profile cards.");
  return data;
}

export default function WorkCards({openingKey,onDetailsChange,onSourceChange,profileId,disabled,selectedId,onUseCard,reset,recipientRole}:Props) {
  const url="/api/whatsapp-job-card?profile="+encodeURIComponent(profileId);
  const [data,setData]=useState<Cards>();
  const [key,setKey]=useState("");
  const [image,setImage]=useState<{key:string;src:string;blob?:Blob}>();
  const [error,setError]=useState("");
  const [saving,setSaving]=useState(false);
  const [revision,reload]=useState(0);
  const [notice,setNotice]=useState("");
  const facts=data?.available[key];
  const saved=data?.history.find(c=>c.generated_key===key);
  const busy=disabled||saving;
  const receive=useEffectEvent((next:Cards)=>{
    if(JSON.stringify(next)===JSON.stringify(data)) return;
    const keys=Object.keys(next.available);
    const changed=data && Object.keys(data.available).sort().join()!==[...keys].sort().join();
    if(changed){
      onDetailsChange?.();
      if(!next.available[key]){
        if(selectedId && saved?.id===selectedId) reset?.();
        setImage(undefined);
        setNotice(keys.length>1?"Details changed. Choose the opening to share.":"Details updated. Review the new preview.");
      }
    }
    setData(next);
    setError("");
    setKey(old=>openingKey || (next.available[old]?old:keys.length>1 && data ? "" : keys[0]||""));
  });
  const [syncError,setSyncError]=useState(false);
  useEffect(()=>{
    if(saving) return;
    const controller=new AbortController();
    let pending=false;
    async function check(){
      if(pending || document.hidden) return;
      pending=true;
      try{
        const next=await read(url+"&generated=1",{signal:controller.signal});
        if(!controller.signal.aborted){setSyncError(false);receive(next);}
      }catch{
        if(!controller.signal.aborted)setSyncError(true);
      }finally{pending=false;}
    }
    void check();
    const timer=window.setInterval(check,30000);
    window.addEventListener("focus",check);
    document.addEventListener("visibilitychange",check);
    return ()=>{
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus",check);
      document.removeEventListener("visibilitychange",check);
    };
  },[url,revision,saving]);

  useEffect(()=>{
    if(!facts) return;
    let active=true;
    let objectUrl="";
    async function preview(f:CardFacts) {
      if(saved){
        const d=await read(url+"&card="+saved.id);
        if(active) setImage({key,src:d.image_url});
      }else{
        const blob=await renderWorkCard(f);
        if(!active) return;
        objectUrl=URL.createObjectURL(blob);
        setImage({key,src:objectUrl,blob});
      }
    }
    preview(facts).catch(e=>{if(active)setError(e.message);});
    return ()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[facts,saved,key,url]);
  const ready=image?.key===key?image:undefined;
  const usable=facts && !!(facts.skills.length||facts.locations.length||facts.wage);
  const wrongRole=recipientRole && facts?.role===recipientRole;
  useEffect(()=>{
    if(!onSourceChange)return;
    onSourceChange(!syncError && saved && facts && usable && ready && !ready.blob && !wrongRole && data?.enabled
      ? {profileId,id:saved.id,preview:ready.src,facts} : null);
    return ()=>onSourceChange(null);
  },[profileId,onSourceChange,saved,facts,usable,ready,wrongRole,data?.enabled,syncError]);
  async function load(){
    if(!facts||!ready||busy||!usable||wrongRole)return;
    setSaving(true);setError("");setNotice("");
    try{
      let id=saved?.id;
      if(!id && ready.blob){
        const form=new FormData();
        form.set("profile_id",profileId);form.set("generated_key",key);form.set("image",ready.blob,"profile.jpg");
        const result=await read("/api/whatsapp-job-card",{method:"POST",body:form});
        id=result.job_card.id;
      }
      if(!id) throw new Error("Missing card reference.");
      const current=await read(url+"&generated=1") as Cards;
      if(!current.available[key])throw new Error("Details changed. Review the updated preview.");
      setData(current);
      if(onUseCard){
        const preview=await read(url+"&card="+id);
        onUseCard(id,preview.image_url,facts);
      }
      setNotice(onUseCard?"Card attached. Review the message before sending.":"Saved to this profile.");
    }catch(e){setError(e instanceof Error?e.message:"Cannot save card.");}
    finally{setSaving(false);}
  }
  return <section className="panel p-3 space-y-3 text-sm">
    <div className="flex flex-wrap gap-2 items-center justify-between">
      <strong>{onUseCard?"Recommended card":onSourceChange?"Card to share":"Profile card"}</strong>
      <button type="button" className="text-teal-800 font-semibold" disabled={busy} onClick={()=>{
        reset?.();setNotice("");setError("");setImage(undefined);setData(undefined);reload(n=>n+1);
      }}>Refresh details</button>
    </div>
    {openingKey && data && !data.available[openingKey] && <p role="alert">The matched opening changed. Close this preview and review the match again.</p>}
    {!openingKey && data && Object.keys(data.available).length>1 && <select aria-label="Card for opening or preference" className="field w-full"
      value={key} disabled={busy} onChange={e=>{reset?.();setKey(e.target.value);setImage(undefined);setError("");setNotice("");}}>
      {!key && <option value="" disabled>Choose an opening or preference</option>}
      {Object.entries(data.available).map(([k,f],i)=><option key={k} value={k}>{i+1}. {f.skills.join(", ")||"—"} · {f.locations.join(", ")||"—"} · {f.wage||"—"} {f.period}</option>)}
    </select>}
    {error && <p role="alert" className="text-rose-700">{error}</p>}
    {data && !data.enabled && facts && <p className="text-xs muted">Preview only until card storage is enabled.</p>}
    {!error && !ready && (!data||facts) && <p role="status">Preparing card…</p>}
    {syncError && <p role="alert">Could not verify current details. Retrying automatically.</p>}
    {data&&!Object.keys(data.available).length&&<p className="muted">No employee or employer card available.</p>}
    {ready && facts && <>
      <Image src={ready.src} alt="फ़ला प्रोफ़ाइल कार्ड" width={1080} height={1350} unoptimized referrerPolicy="no-referrer"
        className="w-full max-w-xs h-auto mx-auto rounded-lg border border-stone-100"/>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <span className="text-xs muted">{!usable?"Needs details":saved?"Saved · "+saved.id.slice(0,8):"New preview"}</span>
        {wrongRole?<span>Switch the recipient template.</span>: (onUseCard||!saved)&&
          <button type="button" className="btn btn-primary" disabled={syncError||!data?.enabled||busy||!usable||!!(saved&&selectedId===saved.id)}
            onClick={()=>void load()}>{saving?"Preparing…":onUseCard?(saved&&selectedId===saved.id?"Attached":"Load and use"):onSourceChange?"Save and use for matches":"Save to profile"}</button>}
      </div>
    </>}
    {notice&&<p role="status" className="text-teal-800">{notice}</p>}
    {!onUseCard && !!data?.history.length && <details><summary className="cursor-pointer font-medium">Card and WhatsApp history ({data.history.length})</summary>
      {data.history.map(c=><div className="mt-2 border-t pt-2 text-xs break-words" key={c.id}>
        <strong>{data.available[c.generated_key]?"Current":"Previous"} · {Array.isArray(c.card_snapshot?.skills) && c.card_snapshot.skills.length ? c.card_snapshot.skills.join(", ") : "—"} · {date(c.created_at)}</strong>
        <p>Card ID {c.id}</p>
        {!c.shares.length && <p>No recorded shares</p>}
        {c.shares.map((a,i)=><p key={i} className="mt-1">{date(a.sent_at)} · {a.recipient||"Recipient"} •••• {a.suffix} · {a.status} {a.message_id}</p>)}
      </div>)}
    </details>}
  </section>;
}
