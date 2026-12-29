import { useState } from "react";
import { inboundApi } from "@/lib/inbound";
import type { Person } from "./page";
import type { Row } from "write-excel-file/browser";

type Pair = Required<Pick<Person, "profile_id" | "match_percent" | "eligible" | "strength" | "reason">> & {
  employer_id: string; opening_number: number; preference_number: number;
  maximum: number; points: Record<string, number>;
  checks: Record<string, boolean | null>;
};
const percent = (value: number) => ({ value, format: "0.00%" });
function sheet(name: string, headers: string[], data: Row[]) {
  return { sheet: name, stickyRowsCount: 1, stickyColumnsCount: 1,
    columns: headers.map(h => ({ width: h === "Reason" || h === "Details" ? 72 :
      h.includes("ID") ? 39 : Math.max(18, h.length + 4) })),
    data: [headers.map(value => ({ value, fontWeight: "bold" as const, color: "#FFFFFF", backgroundColor: "#115E59" })), ...data] };
}

export function analysisSheets(rows: Person[], pairs: Pair[]) {
  const jobs = rows.filter(p => p.caller_type === "employer");
  const workers = rows.filter(p => p.caller_type === "employee");
  const stats = new Map(rows.map(p => [p.profile_id, { name: p.name || "", count: 0, best: 0 }]));
  const details: Row[] = [];
  let eligible = 0;
  for (const m of pairs) {
    const job = stats.get(m.employer_id), worker = stats.get(m.profile_id);
    if (!job || !worker) throw Error("Directory changed. Refresh and retry.");
    if (m.eligible) eligible++;
    for (const s of [job, worker]) {
      if (m.eligible) s.count++;
      s.best = Math.max(s.best, m.match_percent);
    }
    const p = m.points;
    details.push([job.name, worker.name, percent(m.match_percent / 100), m.eligible ? "Yes" : "Review",
      m.strength, m.reason, p.Skill, p.Location, p.Pay, p.Experience ?? null, p.Specialization ?? null,
      Object.values(p).reduce((a,b) => a+b, 0), m.maximum,
      ...["skills","locations","wage"].map(k => m.checks[k] == null ? "Unknown" : m.checks[k] ? "Yes" : "No"),
      m.opening_number, m.preference_number, m.employer_id, m.profile_id]);
  }
  const coverage = (people: Person[]) => people.filter(p => stats.get(p.profile_id)!.count).length;
  const rate = (n: number, d: number) => d ? percent(n/d) : null;
  function profiles(name: string, people: Person[], total: number) {
    return sheet(name, ["Name","Eligible pairs","Eligible %","Best score","Calls reviewed","Profile ID"],
      people.map(p => {
        const s = stats.get(p.profile_id)!;
        return [s.name, s.count, rate(s.count,total), total ? percent(s.best/100) : null, p.calls_reviewed ?? null, p.profile_id];
      }));
  }
  return [
    sheet("Summary", ["Measure","Count","Total","Rate"], [
      ["Eligible pairs", eligible, pairs.length, rate(eligible,pairs.length)],
      ...[jobs,workers].map((list,i) => [i ? "Employees with eligible match" : "Employers with eligible match",
        coverage(list), list.length, rate(coverage(list),list.length)]),
    ].map(row => row as Row)),
    sheet("Matches", ["Employer","Employee","Match %","Eligible","Strength","Reason","Skill /35","Location /25","Pay /20",
      "Experience /10","Specialization /10","Earned","Possible","Skill check","Location check","Pay check",
      "Opening #","Preference #","Employer ID","Employee ID"], details),
    profiles("Employers",jobs,workers.length), profiles("Employees",workers,jobs.length),
    sheet("Requirements", ["Name","Role","Option #","Skills","Locations","Pay (INR)","Period","Team pay","Details","Profile ID"],
      rows.flatMap(p => (p.options?.length ? p.options : [p.terms]).map((t,i) => [
        p.name || "",p.caller_type,i+1,t?.skills?.join(", ") || "",t?.locations?.join(", ") || "",
        t?.wage ?? null,t?.period || "",t?.team ? "Yes" : "",Object.entries(t?.details || {}).map(([k,v]) => k+" = "+v).join(" | "),p.profile_id
      ]))),
    sheet("Scoring", ["Rule","Details"], [
      ["Scope","All directory pairs, once each. Use IDs and option numbers to look up requirements."],
      ["Selection","Skill confirmation takes priority, then recommendation tier, score and pay check."],
      ["Match %","Round down 100 × earned / possible to a whole percent. Base maximum is 80."],
      ["Skill","Exact 35, equivalent or semantic 34, related 20, otherwise 0."],
      ["Location","Preferred 25, relocation 23, commute 22, anywhere in India or semantic 20, otherwise 0."],
      ["Pay","Same period, individual pay. Offer meets request 20, at least 90% earns 15, at least 80% earns 10, else 0."],
      ["Unknown pay","14 if both skill and location pass, 10 if either earns points, otherwise 0."],
      ["Experience","If required, up to 10 proportional to years met, rounded down. Blank adds no maximum."],
      ["Specialization","If required, up to 10 proportional to specialties met, rounded down. Blank adds no maximum."],
      ["Eligible","At least 80%, confirmed skill and location, no known pay shortfall and all required experience and specialties met."],
      ["Eligible %","Eligible pairs divided by all opposite profiles. Blank rates mean no denominator."],
    ].map(([key,value]) => [key,{value,wrap:true}]))
  ];
}

export default function MatchAnalysis({rows,snapshot}: {rows: Person[]; snapshot?: string}) {
  const [progress,setProgress] = useState("");
  const [error,setError] = useState("");
  async function download() {
    setError("");
    try {
      const ids = rows.filter(p => p.caller_type === "employer").map(p => p.profile_id);
      const workers = rows.length - ids.length;
      const pairs: Pair[] = [];
      const batch = Math.max(1,Math.min(10,Math.floor(2000 / Math.max(1,workers))));
      for (let i=0; workers && i<ids.length; i+=batch) {
        setProgress("Scoring employers " + (i+1) + " of " + ids.length);
        const group = ids.slice(i,i+batch);
        const {analysis} = await inboundApi<{analysis: Pair[]}>({action:"work_matches", analysis_employers:group, snapshot});
        if (!analysis) throw Error("The server needs the match analysis update.");
        if (analysis.length !== group.length * workers) throw Error("Directory changed. Refresh and retry.");
        for (const pair of analysis) pairs.push(pair);
      }
      setProgress("Creating workbook…");
      const {default: write} = await import("write-excel-file/browser");
      await write(analysisSheets(rows,pairs)).toFile("match-analysis-"+new Date().toISOString().slice(0,10)+".xlsx");
    } catch(e) { setError(e instanceof Error ? e.message : "Export failed"); }
    finally { setProgress(""); }
  }
  return <div><button className="rounded-lg bg-teal-800 px-4 py-2 text-sm text-white disabled:opacity-60"
    disabled={!!progress} onClick={download}>{progress || "Export all matches to Excel"}</button>
    {error && <p role="alert" className="text-red-700">{error}</p>}</div>;
}
