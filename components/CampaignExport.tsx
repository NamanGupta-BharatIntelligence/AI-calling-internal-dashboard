"use client";

import { useState } from "react";
import { campaignFile, campaignRows, type Audience, type CampaignPair } from "@/lib/campaignExport";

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
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = role+"-campaign-"+Date.now()+"."+format;
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),60000);
      setStatus("Prepared "+pairs.length+" rows. Upload promptly before the image links expire. No messages sent.");
    } catch (error) {
      setStatus((number ? "Row "+number+". " : "")+(error instanceof Error ? error.message : "Export failed.")+" No file exported.");
    } finally { setBusy(false); }
  }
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
