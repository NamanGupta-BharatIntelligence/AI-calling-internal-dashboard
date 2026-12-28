import { hindi } from "./workHindi";

// Values inserted into WhatsApp sentences. Never reuse the standalone card captions.
export const missingWorkerCity = "अपने इलाके";
export const missingWorkerSkill = "किसी भी तरह";
export const missingJobRole = "कोई भी काम";
export const missingJobCity = "तय की जाने वाली जगह";
export const missingWage = "बातचीत के अनुसार";
type Terms = { skills:string[]; locations:string[]; area?:string; wage:number|null;
  minimum?:number|null; maximum?:number|null; period:string|null; team?:boolean };

export function messageJob(job:Terms) {
  const work = job.skills.map(hindi).filter(Boolean).join(", ") || missingJobRole;
  const place = job.locations.map(hindi).join(", ") || hindi(job.area || "") || missingJobCity;
  const money = (n:number) => n.toLocaleString("en-IN");
  const amount = job.minimum && job.maximum && job.minimum!==job.maximum
    ? money(job.minimum)+"–"+money(job.maximum) : job.wage ? money(job.wage) : "";
  const wage = amount && job.period
    ? "₹"+amount+" प्रति "+hindi(job.period)+(job.team?" (टीम)":"") : missingWage;
  return [work,place,wage] as const;
}
