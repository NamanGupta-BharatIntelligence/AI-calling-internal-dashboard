import { inboundApi } from "./inbound";
import { messageJob, missingWorkerCity, missingWorkerSkill } from "./matchMessage";
import { publicRole } from "./publicRole";
import { renderWorkCard, type CardFacts } from "./workCard";
import { hindi } from "./workHindi";

export type CampaignPair = { worker:string; employer:string; suffix:string; opening?:string; info?:PairInfo };
export type Audience = "worker" | "employer";
type PairInfo = { opening_key:string; worker_key:string; match_id:string; request_id:string;
  job_facts?:CardFacts; worker_facts?:CardFacts; saved_card_id?:string|null };
type Cards = { enabled:boolean; available:Record<string,CardFacts>; history:{id:string;generated_key:string}[] };
type Prepared = { recipient_phone:string; media_url:string; reference_id:string };

export function campaignFields(role:Audience, job:CardFacts, worker:CardFacts, requestId:string, count:number) {
  const [work,place,pay] = messageJob(job);
  if (role === "worker") return [
    publicRole.employee, worker.locations.map(hindi).filter(Boolean).join(", ") || missingWorkerCity,
    worker.skills.map(hindi).filter(Boolean).join(", ") || missingWorkerSkill,
    work, place, pay, publicRole.employer,
  ];
  return [publicRole.employer, ...(count === 6 ? [requestId] : []),
    work, hindi(job.workers || "") || "ज़रूरत के अनुसार", place, "1"];
}

async function request<T>(url:string, init?:RequestInit):Promise<T> {
  const response = await fetch(url, {cache:"no-store", ...init});
  const result = await response.json();
  if (!response.ok || result.success === false) throw new Error(result.error || "Could not prepare campaign.");
  return result;
}

async function uploadCard(facts:CardFacts, owner:string, key:string) {
  const form = new FormData();
  form.set("profile_id", owner);
  form.set("generated_key", key);
  form.set("image", await renderWorkCard(facts), "profile.jpg");
  const {job_card} = await request<{job_card:{id:string}}>("/api/whatsapp-job-card",{method:"POST",body:form});
  return job_card.id;
}

export async function campaignRows(pairs:CampaignPair[], role:Audience, progress:(n:number)=>void,
  onFailure?:(pair:CampaignPair,reason:string)=>void) {
  const name = role === "worker" ? "worker_job_match" : "employer_profile_matches_hi";
  const {template} = await request<{template:{fields:string[];header_type:string}}>("/api/whatsapp-template?name="+name);
  const count = template.fields.length;
  if (template.header_type !== "IMAGE" || !(role === "worker" ? count === 7 : [5,6].includes(count))) {
    throw new Error("The template has changed. Review its fields before exporting.");
  }
  const rows = [["recipient_phone","media_url","reference_id","template_name",...template.fields.map(n=>"variable_"+n)]];
  const cache = new Map<string,Promise<Cards>>();
  const uploads = new Map<string,Promise<string>>();
  async function load(id:string) {
    if (!cache.has(id)) cache.set(id, request<Cards>("/api/whatsapp-job-card?generated=1&profile="+encodeURIComponent(id)));
    return cache.get(id)!;
  }
  async function prepare(pair:CampaignPair) {
    const info = pair.info ?? await inboundApi<PairInfo>({action:"work_matches",profile_id:pair.employer,
      opening_for_worker:pair.worker,export_pair:true});
    if (!info.match_id || !info.request_id || (pair.opening && pair.opening !== info.opening_key))
      throw new Error("The opening changed or is unavailable. Refresh Matches.");
    const owner = role==="worker" ? pair.employer : pair.worker;
    const key = role==="worker" ? info.opening_key : info.worker_key;
    let job = info.job_facts, worker = info.worker_facts, id = info.saved_card_id;
    if (!job || !worker) {
      const [employer,employee] = await Promise.all([load(pair.employer),load(pair.worker)]);
      if (!employer.enabled || !employee.enabled) throw new Error("Card storage unavailable.");
      job = employer.available[info.opening_key];
      worker = employee.available[info.worker_key];
      id = (role==="worker" ? employer : employee).history.find(c=>c.generated_key===key)?.id;
    }
    if (job?.role !== "employer" || worker?.role !== "employee")
      throw new Error("Card details changed or storage is unavailable. Refresh Matches.");
    const fields = campaignFields(role,job,worker,info.request_id,count);
    if (!id) {
      const cacheKey = owner+":"+key;
      if (!uploads.has(cacheKey)) uploads.set(cacheKey,uploadCard(role==="worker"?job:worker,owner,key));
      id = await uploads.get(cacheKey)!;
    }
    const item = await request<Prepared>("/api/whatsapp-campaign",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({match_id:info.match_id,request_id:crypto.randomUUID(),recipient_role:role,
        recipient_opted_in:true,requirement_id:info.opening_key,worker_card_key:info.worker_key,job_card_id:id,
        template_name:name,template_variables:Object.fromEntries(fields.map((v,i)=>[String(i+1),v]))})});
    if (!pair.suffix || !item.recipient_phone?.endsWith(pair.suffix) || !item.reference_id || !item.media_url?.startsWith("https://"))
      throw new Error("Could not verify the recipient, reference or image URL. Refresh Matches.");
    return [item.recipient_phone,item.media_url,item.reference_id,name,...fields];
  }
  // Keep manual sends fail-fast. Directory exports collect errors in worksheet order.
  const limit = onFailure ? 4 : 1;
  for (let start=0; start<pairs.length; start+=limit) {
    progress(start+1);
    const batch = pairs.slice(start,start+limit);
    const results = await Promise.allSettled(batch.map(prepare));
    for (const [index,result] of results.entries()) {
      if (result.status==="fulfilled") rows.push(result.value);
      else {
        if (!onFailure) throw result.reason;
        onFailure(batch[index],result.reason instanceof Error ? result.reason.message : "Could not prepare row");
      }
    }
  }
  return rows;
}

type DirectoryItem = PairInfo & {profile_id:string; name:string|null; phone_suffix:string;
  worker:string; employer:string; match_name?:string; skip?:string};

export async function firstMatchExcel(role:Audience, progress:(text:string)=>void) {
  const audience = role==="worker" ? "employee" : "employer";
  const plan = await inboundApi<{export_first:string; data:DirectoryItem[]}>({
    action:"work_matches",export_first:audience,recipient_opted_in:true,
  });
  if (plan.export_first!==audience) throw new Error("Update the backend to export first matches.");
  if (!plan.data.length) throw new Error("No profiles found.");
  const review = [["Profile ID","Recipient","Phone ending","First match","Reason"]];
  const skip = (item:DirectoryItem,reason:string) => review.push([
    item.profile_id,item.name || "",item.phone_suffix || "",item.match_name || "",reason,
  ]);
  const pairs:CampaignPair[] = [];
  for (const item of plan.data) {
    if (item.skip) skip(item,item.skip);
    else pairs.push({worker:item.worker,employer:item.employer,suffix:item.phone_suffix,info:item});
  }
  const rows = pairs.length ? await campaignRows(pairs,role,
    n=>progress("Preparing "+n+" of "+pairs.length+"…"),
    (pair,reason)=>skip(pair.info as DirectoryItem,reason)) : [];
  const {default:write} = await import("write-excel-file/browser");
  const sheet = (sheet:string, values:string[][]) => ({sheet, data:values.map(row=>row.map(value=>({type:String,value})))});
  const sheets = [];
  if (rows.length>1) sheets.push(sheet("Campaign",rows));
  if (review.length>1) sheets.push(sheet("Needs review",review));
  return {file:await write(sheets).toBlob(),ready:Math.max(0,rows.length-1),skipped:review.length-1};
}

export async function campaignFile(rows:string[][], format:"csv"|"xlsx") {
  if (format === "xlsx") {
    const {default:write} = await import("write-excel-file/browser");
    return write(rows.map(row=>row.map(value=>({type:String,value})))).toBlob();
  }
  const cell = (s:string) => '"' + (/^\s*[=+@-]/.test(s) ? "'" : "") + s.replaceAll('"','""') + '"';
  return new Blob(["\uFEFF",rows.map(row=>row.map(cell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});
}
