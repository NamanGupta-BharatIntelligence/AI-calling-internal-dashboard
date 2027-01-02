"use client";

import { useCallback, useEffect, useState } from "react";
import CallerTypeSelect from "@/components/CallerTypeSelect";
import DateRangeFilter, { type DateRange } from "@/components/DateRangeFilter";
import FilterStatus, { dateFilterLabel, submitFiltersOnEnter, useAutoApplyFilters } from "@/components/FilterStatus";
import GenderSelect, { type Gender } from "@/components/GenderSelect";
import ProfileCompletionBadge from "@/components/ProfileCompletionBadge";
import ProfileDrawer from "@/components/ProfileDrawer";
import PeopleWorkFilters, { EMPTY_PROFILE_FILTERS, type PeopleFilterOptions } from "@/components/PeopleWorkFilters";
import Pagination from "@/components/Pagination";
import type { api } from "@/lib/api";
import { dur, nf, pretty } from "@/lib/format";
import { inboundApi, PEOPLE_CALLER_LABELS, type InboundList, type InboundTag, type PeopleCallerBucket } from "@/lib/inbound";
import { SEGMENTS } from "@/lib/segments";

// Role filtering is paused with the worker/contractor/unknown status display.
type ProfileCompletion = "" | "complete" | "incomplete" | "unknown";
type Filters = typeof EMPTY_PROFILE_FILTERS & { search: string; caller_type: PeopleCallerBucket | ""; profile_completion: ProfileCompletion; source: string; tag_id: string; gender: Gender; segment: string; callback: string; start: string; end: string };
const EMPTY: Filters = { ...EMPTY_PROFILE_FILTERS, search: "", caller_type: "", profile_completion: "", source: "all", tag_id: "", gender: "", segment: "all", callback: "all", start: "", end: "" };
const FILTER_FIELDS = Object.keys(EMPTY) as (keyof Filters)[];
const CALLER_COUNTS: [PeopleCallerBucket, string][] = [["employer", "Employers"], ["employee", "Employees"], ["ustad", "Ustads"], ["unknown", "Unknown"]];
const ist = (v: string | null) => v ? new Date(v).toLocaleString("en-IN", {
  timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
}) : "—";
const csvCell = (value: unknown) => {
  let s = String(value ?? "");
  if (/^[=+@-]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function SourceMarks({ person }: { person: InboundList["data"][number] }) {
  return <span className="inline-flex items-center gap-1 mr-2 align-middle">
    {person.has_meta_lead && <span title="Meta lead" aria-label="Meta lead" className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-blue-50 text-blue-700">
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" aria-hidden="true">
        <path d="M3 15.5c2.2-5.6 4.6-8.4 7.1-8.4 3.5 0 5.8 9.8 9.1 9.8 1.1 0 2.2-1 3.8-3.6M3 15.5c1.2 2.4 2.4 3.6 3.7 3.6 3.3 0 5.6-12 9.1-12 2 0 4.1 2.8 6.3 8.4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    </span>}
    {person.has_sarvam_call && <span title="Sarvam call" aria-label="Sarvam call" className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-teal-50 text-teal-700">
      <svg viewBox="0 0 24 24" className="w-3 h-3" fill="currentColor" aria-hidden="true">
        <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1.02-.24c1.12.37 2.33.57 3.58.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1C10.61 21 3 13.39 3 4c0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.46.57 3.58.11.36.02.76-.25 1.02l-2.22 2.2Z" />
      </svg>
    </span>}
  </span>;
}

export default function PeoplePage() {
  const [draft, setDraft] = useState<Filters>(EMPTY);
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [data, setData] = useState<InboundList | null>(null);
  const [error, setError] = useState("");
  const [dateError, setDateError] = useState("");
  const [profileFilterError, setProfileFilterError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [tick, setTick] = useState(0);
  const [tags, setTags] = useState<InboundTag[]>([]);
  const [filterOptions, setFilterOptions] = useState<PeopleFilterOptions | null>(null);
  const [filterOptionsFailed, setFilterOptionsFailed] = useState(false);
  const closeDrawer = useCallback(() => setSelected(null), []);

  useEffect(() => {
    let active = true;
    inboundApi<InboundList>({ action: "people", filters, pagination: { page, limit: pageSize } })
      .then((j) => { if (active) { setData(j); setError(""); setLoading(false); } })
      .catch((e) => { if (active) { setError(e.message); setLoading(false); } });
    return () => { active = false; };
  }, [filters, page, pageSize, tick]);
  useEffect(() => {
    let active = true;
    inboundApi<{ tags: InboundTag[] }>({ action: "tags" })
      .then((result) => { if (active) setTags(result.tags || []); })
      .catch((e) => { if (active) setError(e instanceof Error ? e.message : "Could not load tags"); });
    return () => { active = false; };
  }, [tick]);
  useEffect(() => {
    let active = true;
    inboundApi<PeopleFilterOptions>({ action: "people_filter_options" })
      .then((options) => { if (active) { setFilterOptions(options); setFilterOptionsFailed(false); } })
      .catch(() => { if (active) setFilterOptionsFailed(true); });
    return () => { active = false; };
  }, [tick]);
  const request = useCallback((payload: Record<string, unknown>) => inboundApi({ ...payload, scope: "people", filters: { start: filters.start, end: filters.end } }) as ReturnType<typeof api>, [filters.start, filters.end]);
  const apply = (next = draft) => {
    if (next.start && next.end && next.end < next.start) { setDateError("End date must be on or after start date."); return; }
    setDateError("");
    if (next.daily_wage_min && next.daily_wage_max && Number(next.daily_wage_min) > Number(next.daily_wage_max)) {
      setProfileFilterError("Maximum daily wage must be at least the minimum.");
      return;
    }
    setProfileFilterError("");
    setError(""); setData(null); setLoading(true); setPage(1); setFilters({ ...next, search: next.search.trim() });
  };
  const chooseDatePreset = (range: DateRange) => {
    setDraft((current) => ({ ...current, ...range }));
    setDateError("");
  };
  const changeDate = (field: keyof DateRange, value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setDateError("");
  };
  const pick = (key: "caller_type" | "profile_completion" | "source" | "tag_id" | "gender" | "age_group" | "caller_status" | "segment" | "callback") => (e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    setDraft((current) => ({ ...current, [key]: value }));
  };
  const exportCsv = async () => {
    setExporting(true);
    try {
      // Role status is kept in the backend but hidden from this view and its export for now.
      const rows: unknown[][] = [["phone_number", "name", "tags", "call_outcome", "calls", "connected", "callbacks", "total_call_minutes", "longest_call_seconds", "last_call_at", "last_experiment"]];
      let n = 1;
      while (true) {
        const j = await inboundApi<InboundList>({ action: "people", filters, pagination: { page: n, limit: 100 } });
        for (const p of j.data) rows.push([p.phone_number, p.name, (p.tags || []).map((t) => t.name).join("; "), SEGMENTS[p.segment]?.label || p.segment, p.calls, p.connected, p.callbacks, (Number(p.talk_seconds) / 60).toFixed(1), p.best_duration, p.last_call_at, p.last_experiment]);
        if (!j.pagination.has_next_page) break;
        n++;
      }
      const blob = new Blob(["\ufeff" + rows.map((row) => row.map(csvCell).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = "inbound_people.csv"; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { setError(e instanceof Error ? e.message : "Export failed"); }
    setExporting(false);
  };
  const pg = data?.pagination;
  const rows = loading ? [] : data?.data || [];
  const totalPages = Math.max(1, pg?.total_pages || 1);
  const pending = FILTER_FIELDS.some((key) => (key === "search" ? draft.search.trim() : draft[key]) !== filters[key]);
  const filterForm = useAutoApplyFilters(draft, pending, draft.search.trim() !== filters.search ? 300 : 0);
  const hasFilters = FILTER_FIELDS.some((key) => key === "skill"
    ? draft.skill.length || filters.skill.length
    : draft[key] !== EMPTY[key] || filters[key] !== EMPTY[key]);
  const appliedLabels = [
    dateFilterLabel(filters),
    ...([
      ["Search", filters.search],
      ["Caller type", filters.caller_type && PEOPLE_CALLER_LABELS[filters.caller_type]],
      ["Profile", filters.profile_completion === "unknown" ? "Not recorded" : pretty(filters.profile_completion)],
      ["Source", filters.source !== "all" && pretty(filters.source)],
      ["Tag", filters.tag_id && (tags.find((tag) => tag.id === filters.tag_id)?.name || "Selected tag")],
      ["Gender", pretty(filters.gender)],
      ["Best call", filters.segment !== "all" && SEGMENTS[filters.segment]?.label],
      ["Callbacks", filters.callback !== "all" && pretty(filters.callback)],
      ["Willing to relocate", pretty(filters.willing_to_relocate)],
      ["Relocation boundary", filters.relocation_boundary === "anywhere_in_state" ? "Within state" : pretty(filters.relocation_boundary)],
      ["Preferred work", filters.preferred_work_exact],
      ["Skills", filters.skill.join(", ")],
      ["Age", { adult: "18+", minor: "Under 18", unknown: "Not recorded" }[filters.age_group]],
      ["Wage from", filters.daily_wage_min && `₹${nf(filters.daily_wage_min)}`],
      ["Wage to", filters.daily_wage_max && `₹${nf(filters.daily_wage_max)}`],
      ["Caller status", { first_time: "First-time caller", repeat: "Repeat caller", no_calls: "No inbound calls" }[filters.caller_status]],
    ].map(([label, value]) => value ? `${label} · ${value}` : "")),
  ].filter(Boolean);
  const inboundCounts = data?.inbound_callers;

  return <div className="space-y-6">
    <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
      <div><h1 className="text-xl font-semibold tracking-tight">People</h1><p className="text-sm muted mt-1">Find callers and Meta leads, review call history, and export the list.</p></div>
      {!loading && pg && <p className="text-xs muted"><strong className="font-bold text-black">{nf(pg.total_records)}</strong> people · inbound callers and linked Meta leads</p>}
    </section>

    <form ref={filterForm} className="panel space-y-4 p-4" onKeyDown={submitFiltersOnEnter} onSubmit={(event) => { event.preventDefault(); apply(); }}>
      <label className="block"><span className="label block mb-1">Search</span><input type="search" enterKeyHint="go" className="field w-full text-sm" placeholder="Name or phone number" value={draft.search} onChange={(e) => setDraft({ ...draft, search: e.target.value })} /></label>
      <div className="grid gap-3 lg:grid-cols-2">
        <fieldset className="min-w-0 rounded-lg border border-stone-200 p-3">
          <legend className="px-1 text-sm font-semibold">Caller &amp; activity</legend>
          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <CallerTypeSelect value={draft.caller_type} onChange={pick("caller_type")} />
            <label className="min-w-0"><span className="label mb-1 block">Profile completion</span><select className="field w-full text-sm" value={draft.profile_completion} onChange={pick("profile_completion")}>
              <option value="">All profiles</option><option value="complete">Complete</option><option value="incomplete">Incomplete</option><option value="unknown">Not recorded</option>
            </select></label>
            <GenderSelect value={draft.gender} onChange={pick("gender")} />
            <label className="min-w-0"><span className="label mb-1 block">Age</span><select className="field w-full text-sm" value={draft.age_group} onChange={pick("age_group")}>
              <option value="">Any</option><option value="adult">18+</option><option value="minor">Under 18</option><option value="unknown">Not recorded</option>
            </select></label>
            <label className="min-w-0"><span className="label block mb-1">Source</span><select className="field w-full text-sm" value={draft.source} onChange={pick("source")}><option value="all">All sources</option><option value="meta">Meta lead</option><option value="sarvam">Sarvam call</option><option value="meta_only">Meta only</option><option value="sarvam_only">Sarvam only</option><option value="both">Both</option></select></label>
            <label className="min-w-0"><span className="label block mb-1">Tag</span><select className="field w-full text-sm" value={draft.tag_id} onChange={pick("tag_id")}><option value="">All tags</option>{tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}</select></label>
            <label className="min-w-0"><span className="label mb-1 block">Caller status</span><select className="field w-full text-sm" value={draft.caller_status} onChange={pick("caller_status")}>
              <option value="">Any</option><option value="first_time">First-time caller</option><option value="repeat">Repeat caller</option><option value="no_calls">No inbound calls</option>
            </select></label>
            <label className="min-w-0"><span className="label block mb-1">Best call so far</span><select className="field w-full text-sm" value={draft.segment} onChange={pick("segment")}><option value="all">Any</option>{Object.entries(SEGMENTS).filter(([key]) => key !== "not_called").map(([key, segment]) => <option key={key} value={key}>{segment.label}</option>)}</select></label>
            <label className="min-w-0"><span className="label block mb-1">Callbacks</span><select className="field w-full text-sm" value={draft.callback} onChange={pick("callback")}><option value="all">Any</option><option value="called_back">Called back</option><option value="never">Never</option></select></label>
          </div>
        </fieldset>
        <PeopleWorkFilters values={draft} options={filterOptions} optionsFailed={filterOptionsFailed} onChange={(key, value) => {
          setDraft((current) => ({ ...current, [key]: value }));
          setProfileFilterError("");
        }} error={profileFilterError} />
      </div>
      <DateRangeFilter value={draft} applied={filters} onPreset={chooseDatePreset} onChange={changeDate} error={dateError} />
      <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
        <FilterStatus applied={appliedLabels} pending={pending && !dateError && !profileFilterError} applying={loading && !pending} />
        {hasFilters && <button className="btn btn-ghost" type="button" onClick={() => { setDraft(EMPTY); setDateError(""); setProfileFilterError(""); }}>Reset filters</button>}
        <button className="btn btn-primary min-h-11 min-w-24" type="submit">Apply</button>
      </div>
    </form>

    <section className="panel overflow-hidden">
      <div className="p-4 sm:px-5 border-b border-stone-100 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-bold text-sm">Results</h2><p className="text-xs font-bold text-black mt-1">{loading ? "Loading people…" : `${nf(pg?.total_records || 0)} matching people`}</p></div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-3 text-[11px] muted" aria-label="Profile source legend">
            <span className="inline-flex items-center gap-1"><span className="text-blue-700 text-base leading-none" aria-hidden="true">∞</span>Meta lead</span>
            <span className="inline-flex items-center gap-1"><svg viewBox="0 0 24 24" className="w-3 h-3 text-teal-700" fill="currentColor" aria-hidden="true"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1.02-.24c1.12.37 2.33.57 3.58.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1C10.61 21 3 13.39 3 4c0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.46.57 3.58.11.36.02.76-.25 1.02l-2.22 2.2Z" /></svg>Sarvam call</span>
          </div>
          <div className="flex gap-2"><button className="btn btn-ghost" disabled={exporting} onClick={exportCsv}>{exporting ? "Exporting…" : "⇩ Export CSV"}</button><button className="btn btn-ghost" onClick={() => { setLoading(true); setTick((t) => t + 1); }}>↻ Refresh</button></div>
        </div>
      </div>
      {inboundCounts && <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-stone-100 px-4 py-2.5 text-xs sm:px-5" aria-label="Unique inbound callers by type" aria-busy={loading}>
        <span className="font-semibold">Inbound callers</span>
        {CALLER_COUNTS.map(([key, label]) => <span key={key} className="muted"><strong className="mr-1 font-bold text-black tabular-nums">{loading ? "…" : nf(inboundCounts[key] ?? 0)}</strong>{label}</span>)}
      </div>}
      {error && <div className="px-6 py-3 text-sm text-rose-700 bg-rose-50 border-b border-rose-100">{error}</div>}
      <div className="overflow-x-auto"><table className="tbl w-full text-left min-w-[960px]"><thead><tr><th>Person</th><th>Profile completion</th><th>Best call</th><th className="num">Calls</th><th className="num">Time on calls</th><th>Last call</th><th /></tr></thead><tbody>
        {rows.map((p) => { const segment = SEGMENTS[p.segment] || SEGMENTS.not_called; return <tr key={p.profile_id} className="row-link" onClick={() => setSelected(p.profile_id)}>
          <td className="!py-4"><div className="font-semibold text-sm"><SourceMarks person={p} />{p.name || "Name not provided"}</div><div className="text-[11px] muted mono mt-1">{p.phone_number || "No phone"}</div>
            <div className="mt-2 flex flex-wrap gap-1">
              {p.caller_type !== undefined && <span className={`chip ${p.caller_type && p.caller_type !== "unknown" ? "bg-teal-50 text-teal-800" : "bg-stone-100 text-stone-700"}`}>{PEOPLE_CALLER_LABELS[p.caller_type || "unknown"]}</span>}
              {p.tags?.map((t) => <span key={t.id} className="chip bg-teal-50 text-teal-800">{t.name}</span>)}
            </div>
          </td>
          <td className="!py-4"><ProfileCompletionBadge value={p.profile_completed} /></td>
          <td className="!py-4"><span className={`chip ${segment.cls}`}>{segment.label}</span>{p.callbacks > 0 && <div className="text-[11px] text-sky-700 mt-1.5">Called back {nf(p.callbacks)} {p.callbacks === 1 ? "time" : "times"}</div>}</td>
          <td className="num !py-4"><div className="font-semibold text-sm">{nf(p.calls)}</div><div className="text-[11px] muted">{nf(p.connected)} connected</div></td>
          <td className="num !py-4"><div className="font-semibold text-sm">{(Number(p.talk_seconds) / 60).toFixed(1)} min</div><div className="text-[11px] muted">best {dur(p.best_duration)}</div></td>
          <td className="text-xs !py-4"><div>{ist(p.last_call_at)}</div><div className="text-[11px] muted mt-1">{p.last_experiment || ""}</div></td>
          <td className="text-teal-700 text-xs font-semibold !py-4">View →</td>
        </tr>; })}
      </tbody></table></div>
      {(loading || !rows.length) && <div className="p-12 text-center text-sm muted">{loading ? "Loading people…" : "No people match these filters."}</div>}
      <div className="px-5 sm:px-6 py-4 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center gap-4 sm:justify-between">
        <div className="flex items-center gap-2 text-xs muted"><label htmlFor="people-page-size">Rows per page</label><select id="people-page-size" className="field !py-1.5 !px-2" value={pageSize} onChange={(e) => { setLoading(true); setPage(1); setPageSize(Number(e.target.value)); }}><option value={20}>20</option><option value={50}>50</option><option value={100}>100</option></select><span>{loading ? "Loading…" : `Showing ${pg?.total_records ? (page - 1) * pageSize + 1 : 0}–${Math.min(page * pageSize, pg?.total_records || 0)} of ${nf(pg?.total_records || 0)}`}</span></div>
        <Pagination page={page} totalPages={totalPages} onChange={(next) => { setLoading(true); setPage(next); }} />
      </div>
    </section>
    <ProfileDrawer id={selected} onClose={closeDrawer} request={request} historyFilters tagsEnabled matchingEnabled compactDetails onProfileChange={() => setTick((t) => t + 1)} />
  </div>;
}
