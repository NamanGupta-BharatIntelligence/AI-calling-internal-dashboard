"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { dateTime, nf } from "@/lib/format";

type Exp = { id: string; name?: string; app_version?: number; prompt_snapshot?: string; prompt_snapshot_at?: string; prompt_snapshot_meta?: Record<string, any> };

export default function PromptModal({ id, onClose }: { id: string | null; onClose: () => void }) {
  return id ? <PromptBody key={id} id={id} onClose={onClose} /> : null;
}

function PromptBody({ id, onClose }: { id: string; onClose: () => void }) {
  const [x, setX] = useState<Exp | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api({ action: "prompt", experiment_id: id }).then((j) => setX(j.experiment)).catch((e) => setError(e.message));
  }, [id]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [onClose]);

  const m = x?.prompt_snapshot_meta || {};
  const facts: [string, string][] = x ? [
    ["Agent version", `v${x.app_version ?? "?"}`],
    ["Length", `${nf(m.chars)} characters`],
    ["Saved", dateTime(x.prompt_snapshot_at)],
    ["Fingerprint", String(m.sha256 || "").slice(0, 12) || "—"],
    ["Sarvam app", m.sarvam_app_id || "—"],
  ] : [];

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-stone-900/25" onClick={onClose} />
      <aside className="absolute right-0 top-0 h-full w-full max-w-2xl bg-white border-l border-[var(--line)] flex flex-col">
        <div className="px-6 py-4 border-b border-[var(--line)] flex justify-between items-start gap-3">
          <div className="min-w-0">
            <p className="label">Prompt snapshot · {id}</p>
            <h2 className="text-lg font-semibold mt-0.5 truncate">{x?.name || id}</h2>
          </div>
          <div className="flex gap-2 shrink-0">
            <button className="btn btn-ghost" disabled={!x} onClick={async () => { try { await navigator.clipboard.writeText(x?.prompt_snapshot || ""); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {} }}>{copied ? "Copied" : "Copy"}</button>
            <button className="btn btn-ghost" onClick={onClose} aria-label="Close">Close</button>
          </div>
        </div>
        {error && <p className="p-6 text-sm text-rose-700">{error}</p>}
        {!x && !error && <p className="p-6 text-sm muted">Loading…</p>}
        {x && (
          <div className="flex-1 overflow-y-auto">
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3 px-6 py-4 border-b border-[var(--line)]">
              {facts.map(([k, v]) => <div key={k} className="min-w-0"><dt className="label">{k}</dt><dd className="mt-0.5 text-[13px] tnum break-words">{v}</dd></div>)}
            </dl>
            {m.intro?.audio && (
              <div className="px-6 py-4 border-b border-[var(--line)]">
                <p className="label">Opening line</p>
                <p className="mt-1 text-[14px] leading-relaxed">{m.intro.audio}</p>
              </div>
            )}
            <div className="px-6 py-4">
              <p className="label mb-2">Full prompt</p>
              <pre className="mono leading-relaxed whitespace-pre-wrap break-words text-stone-800">{x.prompt_snapshot || "No prompt saved for this experiment."}</pre>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
