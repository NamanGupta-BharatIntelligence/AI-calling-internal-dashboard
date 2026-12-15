"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { api } from "@/lib/api";
import ProfileImagePreview from "@/components/ProfileImagePreview";
import { PEOPLE_CALLER_LABELS, type PeopleCallerBucket } from "@/lib/inbound";
import type { ShareableProfile } from "@/lib/profileImage";

type Candidate = { profile_id: string; name: string | null; phone_suffix: string | null };
type Matches = { caller_type: PeopleCallerBucket | null; candidates: Candidate[]; has_more: boolean };

function candidateLabel(candidate: Candidate) {
  return `${candidate.name || "Name not provided"}${candidate.phone_suffix ? ` · •••• ${candidate.phone_suffix}` : ""}`;
}

export default function ProfileMatching({ profileId, profile, request, onChange }: {
  profileId: string; profile: ShareableProfile; request: typeof api; onChange?: () => void;
}) {
  const id = useId();
  const searchInput = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{ search: string; page: number; data: Matches } | null>(null);
  const [error, setError] = useState<{ search: string; message: string } | null>(null);
  const [selection, setSelection] = useState<{ role: Matches["caller_type"]; items: Candidate[] }>({ role: null, items: [] });
  const [editing, setEditing] = useState(false);
  const [review, setReview] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [preview, setPreview] = useState<"profile" | "send" | null>(null);
  const query = search.trim();

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      request({ action: "matching_candidates", profile_id: profileId, search: query, pagination: { page, limit: 30 } })
        .then((data: Matches) => {
          if (!active) return;
          setError(null);
          setResult((previous) => ({ search: query, page, data: {
            ...data,
            candidates: page > 1 && previous?.search === query && previous.data.caller_type === data.caller_type
              ? [...new Map([...previous.data.candidates, ...data.candidates].map((item) => [item.profile_id, item])).values()]
              : data.candidates,
          } }));
        })
        .catch((error: unknown) => {
          if (active) setError({ search: query, message: error instanceof Error ? error.message : "Could not load matches" });
        });
    }, query ? 250 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [profileId, query, page, refresh, request]);

  const role = result?.data.caller_type;
  const canMatch = Boolean(role && role !== "unknown");
  const selected = selection.role === role ? selection.items : [];
  const counterpart = role === "employee" ? "employers and Ustads" : "employees";
  const visibleError = error?.search === query ? error.message : "";
  const current = result?.search === query ? result.data : null;

  const toggle = (candidate: Candidate) => {
    if (!role || role === "unknown") return;
    setSelection({ role, items: selected.some((item) => item.profile_id === candidate.profile_id)
      ? selected.filter((item) => item.profile_id !== candidate.profile_id)
      : [...selected, candidate] });
  };

  const saveRole = async () => {
    if (!review || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      await request({ action: "set_profile_caller_type", profile_id: profileId, caller_type: review });
      setSelection({ role: null, items: [] });
      setEditing(false);
      setReview("");
      setSearch("");
      setPage(1);
      setResult(null);
      setRefresh((value) => value + 1);
      onChange?.();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not save caller type");
    } finally {
      setSaving(false);
    }
  };

  return <section className="overflow-hidden rounded-xl border border-stone-200 bg-white" aria-labelledby={`${id}-heading`}>
    <div className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`${id}-heading`} className="text-sm font-semibold">Manual matching</h3>
        <div className="flex flex-wrap items-center gap-2">
          {result && <span className={`chip ${canMatch ? "bg-teal-50 text-teal-800" : "bg-stone-100 text-stone-700"}`}>{PEOPLE_CALLER_LABELS[role ?? "unknown"]}</span>}
          {result && <button type="button" className="min-h-9 rounded px-2 text-xs font-semibold text-stone-700 hover:bg-stone-100" disabled={saving}
            aria-expanded={editing} aria-controls={`${id}-review`} onClick={() => { setEditing(!editing); setReview(""); setSaveError(""); }}>
            {editing ? "Cancel" : "Edit caller type"}
          </button>}
          <button type="button" className="btn btn-ghost min-h-10" onClick={() => setPreview("profile")}>Profile</button>
        </div>
      </div>
      {!result && !visibleError && <p className="text-sm muted" role="status">Checking caller type…</p>}
      {visibleError && <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm text-rose-700" role="alert">{visibleError}</p>
        <button type="button" className="btn btn-ghost" onClick={() => { setError(null); setRefresh((value) => value + 1); }}>Retry</button>
      </div>}
      {result && !canMatch && !editing && <p className="text-sm muted">Set a caller type to find matches.</p>}
      <div id={`${id}-review`} hidden={!editing}>
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-36 flex-1 text-xs muted sm:flex-none">Caller type
            <select className="field mt-1 block min-h-11 w-full" value={review || role || ""} disabled={saving} onChange={(event) => setReview(event.target.value)}>
              <option value="" disabled>Choose caller type</option>
              <option value="employer">Employer</option>
              <option value="employee">Employee</option>
              <option value="ustad">Ustad</option>
              <option value="unknown">Unknown</option>
            </select>
          </label>
          <button type="button" className="btn btn-primary min-h-11" disabled={!review || review === role || saving} onClick={() => { void saveRole(); }}>{saving ? "Saving…" : "Save caller type"}</button>
        </div>
        {saveError && <p className="mt-2 text-sm text-rose-700" role="alert">{saveError}</p>}
      </div>
      {canMatch && !editing && <div className="flex flex-wrap items-center gap-2 rounded-lg bg-stone-50 px-3 py-2">
        <p className="mr-auto text-sm font-medium" role="status">{selected.length} selected</p>
        {selected.length > 0 && <button type="button" className="btn min-h-11 text-stone-700 hover:bg-stone-100"
          onClick={() => setSelection({ role: null, items: [] })}>Clear all</button>}
        <button type="button" disabled={!selected.length} className="btn btn-primary min-h-11 min-w-24"
          onClick={() => setPreview("send")}>Send</button>
      </div>}
      {canMatch && !editing && <details className="group rounded-lg border border-stone-200 bg-stone-50 open:bg-white"
        onToggle={(event) => { if (event.currentTarget.open) searchInput.current?.focus({ preventScroll: true }); }}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !event.currentTarget.open) return;
          event.preventDefault();
          event.stopPropagation();
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-3 text-sm font-medium hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-teal-700 [&::-webkit-details-marker]:hidden">
          Select {counterpart}
          <span className="text-xs muted group-open:rotate-180" aria-hidden="true">▾</span>
        </summary>
        <div className="border-t border-stone-200 p-3">
          <label htmlFor={`${id}-search`} className="sr-only">Search {counterpart}</label>
          <input ref={searchInput} id={`${id}-search`} type="search" className="field min-h-11 w-full" placeholder="Search by name or last 4 digits" maxLength={100}
            value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
          {!current && !visibleError && <p className="mt-3 text-sm muted" role="status">Searching…</p>}
          {current && !current.candidates.length && <p className="mt-3 text-sm muted">No matching {counterpart} found.</p>}
          {current && current.candidates.length > 0 && <fieldset className="mt-2 max-h-56 space-y-1 overflow-y-auto">
            <legend className="sr-only">Available {counterpart}</legend>
            {current.candidates.map((candidate) => <label key={candidate.profile_id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 text-sm hover:bg-stone-50 has-checked:bg-teal-50">
              <input type="checkbox" name={`${id}-match`} value={candidate.profile_id} className="size-4 shrink-0 accent-teal-700"
                checked={selected.some((item) => item.profile_id === candidate.profile_id)} onChange={() => toggle(candidate)} />
              <span className="min-w-0 break-words">{candidateLabel(candidate)}</span>
            </label>)}
          </fieldset>}
          {current?.has_more && <button type="button" className="btn btn-ghost mt-2 min-h-10 w-full" disabled={result?.page !== page}
            onClick={() => setPage((value) => value + 1)}>{result?.page === page ? "Load more" : "Loading…"}</button>}
        </div>
      </details>}
      {!editing && selected.length > 0 && <ul className="flex max-h-24 flex-wrap gap-2 overflow-y-auto" aria-label="Selected recipients">
        {selected.map((candidate) => <li key={candidate.profile_id} className="max-w-full">
          <button type="button" className="flex min-h-9 max-w-full items-center gap-2 rounded-full bg-teal-50 px-3 text-left text-xs font-medium text-teal-900 hover:bg-teal-100"
            aria-label={`Remove ${candidateLabel(candidate)}`} onClick={() => toggle(candidate)}>
            <span className="min-w-0 break-words">{candidateLabel(candidate)}</span><span aria-hidden="true">×</span>
          </button>
        </li>)}
      </ul>}
    </div>
    {preview && <ProfileImagePreview profile={profile} role={role} onClose={() => setPreview(null)}
      recipients={preview === "send" ? selected.map((candidate) => ({ id: candidate.profile_id, label: candidateLabel(candidate) })) : undefined} />}
  </section>;
}
