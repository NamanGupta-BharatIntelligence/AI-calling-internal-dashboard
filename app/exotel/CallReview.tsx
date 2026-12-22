"use client";

import { useEffect, useRef, useState } from "react";
import { inboundApi } from "@/lib/inbound";

type Call = {
  id: string; created_at: string; direction: string; callback: boolean; submitted: boolean;
  caller_name: string | null; recipient_name: string | null; outcome: string; seconds: number | null;
  recorded: boolean; upload_status: string | null; total: number;
};
export const statuses: Record<string, string> = {
  completed: "Call was successful",
  employee_missed: "Employee didn’t pick up", employer_missed: "Employer didn’t pick up",
  employee_busy: "Employee line busy", employer_busy: "Employer line busy",
  unknown_missed: "Didn't pick up · role unknown", unknown_busy: "Busy · role unknown",
  unknown_participant: "Conflicting call details",
  canceled: "Call canceled", failed: "Call failed", submission_failed: "Couldn’t start call",
  submission_uncertain: "Call start unconfirmed", submitted: "Submitted", routing: "Connecting", pending: "Pending",
};
const date = new Intl.DateTimeFormat("en-IN", {timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short"});

function Playback({ id }: { id: string }) {
  const [url, setUrl] = useState("");
  const [text, setText] = useState("Loading transcript…");
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    let objectUrl = "";
    const path = "/api/exotel/" + id;
    fetch(path, {signal}).then(async response => {
      if (!response.ok) throw Error();
      const blob = await response.blob();
      if (!signal.aborted) {
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      }
    }).catch(() => { if (!signal.aborted) setUrl("error"); });
    fetch(path + "?transcript", {signal}).then(async response => {
      if (!response.ok) throw Error();
      const data = await response.json();
      setText(data.full_text || ("Transcript " + (data.status || "unavailable")));
    }).catch(() => { if (!signal.aborted) setText("Transcript unavailable"); });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);
  return <div className="space-y-3">
    {!url ? "Loading audio…" : url === "error" ? "Audio unavailable. Close and reopen to retry." :
      <audio className="w-full" aria-label="Match call recording" controls src={url} onError={() => setUrl("error")} />}
    <h4 className="font-semibold">Transcript</h4>
    <p className="max-h-56 overflow-auto whitespace-pre-wrap leading-relaxed">{text}</p>
  </div>;
}

// Matches the exotel_calls endpoint's fixed page size.
const PAGE_SIZE = 20;

function CallPagination({ page, count, total, change }: {
  page: number; count: number; total: number; change: (page: number) => void;
}) {
  const pages = Math.ceil(total / PAGE_SIZE);
  const offset = (page - 1) * PAGE_SIZE;
  const start = Math.max(1, Math.min(page - 2, pages - 4));
  const numbers = Array.from({ length: Math.min(5, pages) }, (_, i) => start + i);
  if (start > 1) numbers.unshift(1);
  if (start + 4 < pages) numbers.push(pages);
  return <nav aria-label="Call pages" className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-3">
    <span className="text-xs muted" aria-live="polite">
      {count ? `Showing ${offset + 1}–${offset + count} of ${total} calls` : "No calls on this page"} · {PAGE_SIZE} rows per page
    </span>
    {(pages > 1 || page > 1) && <div className="flex flex-wrap items-center gap-1">
      <button type="button" className="btn btn-ghost" disabled={page === 1} onClick={() => change(page - 1)}>Previous</button>
      {numbers.map((n, i) => <span className="inline-flex items-center" key={n}>
        {i > 0 && n > numbers[i - 1] + 1 && <span aria-hidden="true" className="px-1 muted">…</span>}
        <button type="button" aria-label={`Page ${n}`} aria-current={n === page ? "page" : undefined}
          className={`h-9 min-w-9 rounded-lg text-sm font-medium ${n === page ? "bg-stone-900 text-white" : "hover:bg-stone-100"}`}
          onClick={() => change(n)}>{n}</button>
      </span>)}
      <button type="button" className="btn btn-ghost" disabled={page >= pages} onClick={() => change(page + 1)}>Next</button>
    </div>}
  </nav>;
}

function CallPage({ filters, page, change }: {
  filters: Record<string, string>; page: number; change: (page: number) => void;
}) {
  const [calls, setCalls] = useState<Call[]>();
  const [open, setOpen] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    inboundApi<{rows: Call[]}>({action: "exotel_calls", filters, page})
      .then(data => { if (active) setCalls(data.rows); })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [filters, page]);
  if (error) return <p role="alert">{error}</p>;
  if (!calls) return <p>Loading calls…</p>;
  const total = calls[0]?.total ?? 0;
  return <>
    {calls.map(c => {
      const employer = c.direction === "employer";
      const roles = c.direction === "unknown" ? ["Caller", "Recipient"] :
        employer ? ["Employer", "Employee"] : ["Employee", "Employer"];
      return <article key={c.id} className="border-t border-stone-200 py-4 text-sm">
        <div className="flex flex-wrap gap-3 items-center">
          <div className="flex-1 min-w-48">
            <p className="text-xs muted">{date.format(new Date(c.created_at))} IST · {c.callback ? "Incoming" : c.submitted ? "Outgoing" : "Submission unconfirmed"}</p>
            <p className="font-medium mt-1">{c.caller_name || roles[0]} → {c.recipient_name || roles[1]}</p>
            <p className="text-xs muted">{roles.join(" → ")}</p>
          </div>
          <span className={c.outcome === "completed" ? "text-teal-800" : "text-amber-800"}>{statuses[c.outcome] ?? c.outcome.replaceAll("_", " ")}</span>
          <span className="w-16 text-right">{c.seconds === null ? "—" : c.seconds + "s"}</span>
          {c.recorded ? <button aria-expanded={open === c.id} className="btn btn-ghost min-w-32" onClick={() => setOpen(open === c.id ? "" : c.id)}>
            {open === c.id ? "Close" : "▶ Listen & read"}
          </button> : <span className="min-w-32 text-center muted text-xs">
            {c.upload_status === "pending" ? "Processing audio" : "No recording"}
          </span>}
        </div>
        {open === c.id && <div className="bg-stone-50 rounded-lg p-4 mt-3 break-words">
          <Playback id={c.id} />
        </div>}
      </article>;
    })}
    <CallPagination page={page} count={calls.length} total={total} change={change} />
  </>;
}

export default function CallReview({filters}: {filters: Record<string,string>}) {
  const [page, setPage] = useState(1);
  const heading = useRef<HTMLHeadingElement>(null);
  function change(next: number) {
    if (next === page) return;
    setPage(next);
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }
  return <section className="panel p-5">
    <h2 ref={heading} tabIndex={-1} className="font-semibold mb-4 scroll-mt-4">Call review</h2>
    <CallPage key={page} page={page} change={change} filters={filters} />
  </section>;
}
