import { inboundApi } from "./inbound";
import { messageJob, missingWorkerCity, missingWorkerSkill } from "./matchMessage";
import { publicRole } from "./publicRole";
import { renderWorkCard, type CardFacts } from "./workCard";
import { hindi } from "./workHindi";

export type CampaignPair = { worker:string; employer:string; suffix:string; opening?:string };
export type Audience = "worker" | "employer";
type PairInfo = { opening_key:string; worker_key:string; match_id:string; request_id:string };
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

async function cardId(cards:Cards, owner:string, key:string) {
  const saved = cards.history.find(c => c.generated_key === key);
  if (saved) return saved.id;
  const form = new FormData();
  form.set("profile_id", owner);
  form.set("generated_key", key);
  form.set("image", await renderWorkCard(cards.available[key]), "profile.jpg");
  const {job_card} = await request<{job_card:{id:string}}>("/api/whatsapp-job-card",{method:"POST",body:form});
  cards.history.push({id:job_card.id,generated_key:key});
  return job_card.id;
}

export async function campaignRows(pairs:CampaignPair[], role:Audience, progress:(n:number)=>void) {
  const name = role === "worker" ? "worker_job_match" : "employer_profile_matches_hi";
  const {template} = await request<{template:{fields:string[];header_type:string}}>("/api/whatsapp-template?name="+name);
  const count = template.fields.length;
  if (template.header_type !== "IMAGE" || !(role === "worker" ? count === 7 : [5,6].includes(count))) {
    throw new Error("The template has changed. Review its fields before exporting.");
  }
  const rows = [["recipient_phone","media_url","reference_id","template_name",...template.fields.map(n=>"variable_"+n)]];
  const cache = new Map<string,Cards>();
  async function load(id:string) {
    if (!cache.has(id)) cache.set(id, await request<Cards>("/api/whatsapp-job-card?generated=1&profile="+encodeURIComponent(id)));
    return cache.get(id)!;
  }
  for (const pair of pairs) {
    progress(rows.length);
    const info = await inboundApi<PairInfo>({action:"work_matches",profile_id:pair.employer,
      opening_for_worker:pair.worker,export_pair:true});
    if (!info.match_id || !info.request_id || (pair.opening && pair.opening !== info.opening_key))
      throw new Error("The opening changed or is unavailable. Refresh Matches.");
    const employer = await load(pair.employer);
    const employee = await load(pair.worker);
    const job = employer.available[info.opening_key], worker = employee.available[info.worker_key];
    if (!employer.enabled || !employee.enabled || job?.role !== "employer" || worker?.role !== "employee")
      throw new Error("Card details changed or storage is unavailable. Refresh Matches.");
    const fields = campaignFields(role,job,worker,info.request_id,count);
    const id = role === "worker" ? await cardId(employer,pair.employer,info.opening_key)
      : await cardId(employee,pair.worker,info.worker_key);
    const item = await request<Prepared>("/api/whatsapp-campaign",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({match_id:info.match_id,request_id:crypto.randomUUID(),recipient_role:role,
        recipient_opted_in:true,requirement_id:info.opening_key,worker_card_key:info.worker_key,job_card_id:id,
        template_name:name,template_variables:Object.fromEntries(fields.map((v,i)=>[String(i+1),v]))})});
    if (!pair.suffix || !item.recipient_phone?.endsWith(pair.suffix) || !item.reference_id || !item.media_url?.startsWith("https://"))
      throw new Error("Could not verify the recipient, reference or image URL. Refresh Matches.");
    rows.push([item.recipient_phone,item.media_url,item.reference_id,name,...fields]);
  }
  return rows;
}

export async function campaignFile(rows:string[][], format:"csv"|"xlsx") {
  if (format === "xlsx") {
    const {default:write} = await import("write-excel-file/browser");
    return write(rows.map(row=>row.map(value=>({type:String,value})))).toBlob();
  }
  const cell = (s:string) => '"' + (/^\s*[=+@-]/.test(s) ? "'" : "") + s.replaceAll('"','""') + '"';
  return new Blob(["\uFEFF",rows.map(row=>row.map(cell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});
}
