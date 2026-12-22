"use client";

import { useState } from "react";
import { campaignFile, campaignRows, firstMatchExcel, type Audience, type CampaignPair } from "@/lib/campaignExport";

const showCampaignExports = false;

function saveFile(file:Blob, filename:string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = filename;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}

export function FirstMatchExport({role}:{role:Audience}) {
  const [busy,setBusy] = useState(false);
  const [status,setStatus] = useState("");
  const audience = role==="worker" ? "employees" : "employers";
  async function download() {
    if (!window.confirm("Export the first match for all "+audience+", ignoring filters? Confirm WhatsApp opt-in for these recipients. No messages will be sent.")) return;
    setBusy(true);
    setStatus("Finding first matches…");
    try {
      const {file,ready,skipped} = await firstMatchExcel(role,setStatus);
      saveFile(file,audience+"-first-matches-"+Date.now()+".xlsx");
      setStatus(ready+" campaign rows · "+skipped+" need review");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not export matches.");
    } finally { setBusy(false); }
  }
  if (!showCampaignExports) return null;
  return <div className="flex flex-wrap items-center gap-2">
    <button type="button" disabled={busy} onClick={download} className="btn btn-primary">
      {busy ? "Exporting…" : "Export Excel · First match for all "+audience}
    </button>
    <span role="status" className="text-xs">{status}</span>
  </div>;
}

export default function CampaignExport({pairs,role,busy,setBusy}:{
  pairs:CampaignPair[]; role:Audience; busy:boolean; setBusy:(value:boolean)=>void;
}) {
  const [format,setFormat] = useState<"csv"|"xlsx">("csv");
  const [status,setStatus] = useState("");
  async function download() {
    if (!window.confirm("Have you reviewed these matches and confirmed WhatsApp opt-in for all recipients? Export prepares references without sending messages.")) return;
    setBusy(true);
    setStatus("Checking template…");
    let number = 0;
    try {
      const rows = await campaignRows(pairs,role,n=>{
        number=n;
        setStatus("Preparing "+n+" of "+pairs.length+"…");
      });
      const file = await campaignFile(rows,format);
      saveFile(file,role+"-campaign-"+Date.now()+"."+format);
      setStatus("Prepared "+pairs.length+" rows. Upload promptly before the image links expire. No messages sent.");
    } catch (error) {
      setStatus((number ? "Row "+number+". " : "")+(error instanceof Error ? error.message : "Export failed.")+" No file exported.");
    } finally { setBusy(false); }
  }
  if (!showCampaignExports) return null;
  return <div className="my-3 rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm">
    <div className="flex flex-wrap items-center gap-2">
      <strong className="mr-auto">{role==="worker"?"Job cards for workers":"Worker cards for employers"} · {pairs.length} messages</strong>
      <select aria-label="Campaign file format" className="field bg-white" disabled={busy} value={format}
        onChange={e=>setFormat(e.target.value==="csv"?"csv":"xlsx")}>
        <option value="csv">CSV</option><option value="xlsx">Excel (.xlsx)</option>
      </select>
      <button type="button" className="btn btn-primary" disabled={busy||!pairs.length} onClick={download}>Export campaign</button>
    </div>
    <p className="mt-1 text-xs" role="status">{status || "Includes image links, references and Hindi template variables. Export sends no messages."}</p>
  </div>;
}
