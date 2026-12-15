import { adLabel, timestamp, type FormAnswerField, type FormAnswerFilter, type FormAnswerSummary, type MetaLead } from "@/lib/callInsights";
import { fmt, nf, pct } from "@/lib/format";

const FORM_FIELDS: { key: FormAnswerField; label: string }[] = [
  { key: "work_type", label: "Work people do" },
  { key: "experience", label: "Years of experience" },
  { key: "willing_to_send_video", label: "Willing to send a video" },
  { key: "city", label: "Cities" },
];

export function MetaFormSummary({ summary, selected, onSelect }: {
  summary: FormAnswerSummary; selected: FormAnswerFilter | null; onSelect: (answer: FormAnswerFilter) => void;
}) {
  const total = summary.summary_total;
  const hasBreakdowns = FORM_FIELDS.some(({ key }) => summary.answer_breakdowns[key]);
  return <section className="border-b border-stone-200 bg-stone-50/70 px-5 py-5">
    <h3 className="font-semibold">Answer breakdown</h3>
    <p className="mt-1 text-sm font-bold text-black">{nf(total)} submissions · {nf(summary.linked_people)} linked profiles</p>
    {hasBreakdowns && <p className="mt-2 text-xs muted">Select an answer to filter the responses.</p>}
    {hasBreakdowns && <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {FORM_FIELDS.map(({ key, label }) => {
        const field = summary.answer_breakdowns[key];
        if (!field) return null;
        const other = field.answered - field.top.reduce((count, answer) => count + answer.submissions, 0);
        return <div key={key} className="rounded-lg border border-stone-200 bg-white p-4">
          <h4 className="text-sm font-semibold">{label}</h4>
          <p className="mt-1 text-xs muted">{nf(field.answered)} of {nf(total)} submissions answered</p>
          <ul className="mt-2 space-y-0.5">
            {field.top.map((answer) => {
              const active = selected?.field === key && selected.value === answer.label;
              const label = answer.label.replaceAll("_", " ");
              const share = pct(answer.submissions, field.answered);
              return <li key={answer.label}>
                <button type="button" aria-pressed={active} onClick={() => onSelect({ field: key, value: answer.label })}
                  className={`block w-full rounded-md px-2 py-2 text-left ${active ? "bg-teal-50 ring-1 ring-teal-600" : "hover:bg-stone-50"}`}>
                  <span className="flex items-start justify-between gap-2 text-xs">
                    <span className="break-words min-w-0">{label}</span>
                    <span className="tnum shrink-0 font-bold text-black">{nf(answer.submissions)} · {share}%</span>
                  </span>
                  <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
                    <span className="block h-full rounded-full bg-teal-600" style={{ width: `${share}%` }} />
                  </span>
                </button>
              </li>;
            })}
            {other > 0 && <li className="flex justify-between gap-2 px-2 py-1 text-xs muted"><span>Other answers</span><span>{nf(other)}</span></li>}
          </ul>
        </div>;
      })}
    </div>}
  </section>;
}

export default function MetaLeadForms({ forms, matchedId, expanded = false }: { forms: MetaLead[]; matchedId?: string | null; expanded?: boolean }) {
  if (!forms.length) return <p className="text-sm muted">No linked Meta submissions.</p>;
  return <div className="space-y-2">{forms.map((form) => {
    const contact = [!expanded && form.full_name, form.phone_number, form.city].filter(Boolean).join(" · ");
    const answers = Object.entries(form.answers);
    return <details key={form.id} open={expanded || form.id === matchedId || undefined} className="rounded-lg border border-stone-200 p-4">
      <summary className="cursor-pointer text-sm font-semibold text-stone-900">
        {expanded ? form.full_name || "Unnamed submission" : adLabel(form.ad_name)}
        <span className="text-xs font-normal muted ml-2">{expanded && `${adLabel(form.ad_name)} · `}{timestamp(form.created_time || form.at)}</span>
        {form.id === matchedId && <span className="chip bg-teal-50 text-teal-800 ml-2">Latest prior form</span>}
      </summary>
      {contact && <p className="text-xs muted mt-3">{contact}</p>}
      <div className="mt-4 border-t border-stone-100 pt-3">
        {answers.length ? <dl className="grid sm:grid-cols-2 gap-x-5 gap-y-3">
          {answers.map(([question, answer]) => <div key={question}><dt className="text-xs muted break-words">{question.replaceAll("_", " ")}</dt><dd className="mt-1 text-sm whitespace-pre-wrap break-words">{fmt(answer)}</dd></div>)}
        </dl> : <p className="text-sm muted">No answers saved.</p>}
      </div>
    </details>;
  })}</div>;
}
