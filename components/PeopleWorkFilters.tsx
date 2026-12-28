import { useEffect, useRef, useState } from "react";

export const EMPTY_PROFILE_FILTERS = {
  willing_to_relocate: "", relocation_boundary: "", preferred_work_exact: "", skill: [] as string[],
  age_group: "", daily_wage_min: "", daily_wage_max: "", caller_status: "",
};

type ProfileFilters = typeof EMPTY_PROFILE_FILTERS;
type SkillGroup = { name: string; all: string | null; items: { label: string; aliases: string[] }[] };
export type PeopleFilterOptions = { skills: string[]; skill_groups?: SkillGroup[]; preferred_work: string[]; daily_wages: number[] };
const FIELD = "field w-full text-sm";
const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0 });

function SavedValueSelect({ label, placeholder, value, options, onChange, loadFailed, format = (value) => value }: {
  label: string;
  placeholder: string;
  value: string;
  options: string[] | undefined;
  onChange: (value: string) => void;
  loadFailed: boolean;
  format?: (value: string) => string;
}) {
  const emptyLabel = options ? (options.length ? placeholder : "No values recorded")
    : loadFailed ? "Options unavailable" : "Loading options…";
  return <select className={FIELD} aria-label={label} value={value} disabled={!value && !options?.length}
    onChange={(event) => onChange(event.target.value)}>
    <option value="">{emptyLabel}</option>
    {value && !options?.includes(value) && <option value={value}>{format(value)}</option>}
    {options?.map((option) => <option key={option} value={option}>{format(option)}</option>)}
  </select>;
}

function SkillPicker({ groups, value, onChange }: {
  groups: SkillGroup[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const picker = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      const menu = picker.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);
  const normalize = (text: string) => text.toLowerCase().replace(/[-_\s]+/g, " ").trim();
  const search = normalize(query);
  const visible = groups.map(group => ({
    ...group,
    items: group.items.filter(item => [group.name, item.label, ...item.aliases]
      .some(text => normalize(text).includes(search))),
  })).filter(group => group.items.length);

  const summary = value.length > 1 ? `${value.length} selected` : value[0] || "Any skill";
  function choice(group: SkillGroup, label: string) {
    const all = group.all;
    const wholeGroup = !!all && value.includes(all);
    function toggle() {
      const next = new Set(value);
      // Use the full category even when the search hides some of its members.
      const members = groups.find(item => item.name === group.name)!.items;
      if (label === all) {
        for (const item of members) next.delete(item.label);
        if (wholeGroup) next.delete(label);
        else next.add(label);
      } else if (wholeGroup && all) {
        next.delete(all);
        for (const item of members) if (item.label !== label) next.add(item.label);
      } else if (!next.delete(label)) {
        next.add(label);
      }
      onChange([...next]);
    }
    return <label key={label} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 hover:bg-stone-100">
      <input type="checkbox" className="accent-teal-700" checked={wholeGroup || value.includes(label)}
        onChange={toggle} />
      {label}
    </label>;
  }

  return <details ref={picker} className="relative text-sm"
    onToggle={event => { if (!event.currentTarget.open) setQuery(""); }}
    onBlur={event => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
    }}
    onKeyDown={event => {
      if (event.key === "Escape") {
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary")?.focus();
      }
    }}>
    <summary className={FIELD + " cursor-pointer truncate"} aria-label={`Skills, ${summary}`} title={value.join(", ")}>
      {summary}
    </summary>
    <div className="absolute right-0 z-30 mt-1 w-full min-w-[min(17rem,75vw)] rounded-lg border border-stone-200 bg-white p-2 shadow-lg">
      <input type="search" className={FIELD} aria-label="Search skills" placeholder="Search skills"
        value={query} onChange={event => setQuery(event.target.value)}
        onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} />
      <div className="flex items-center justify-between p-2 text-xs">
        <span>Match any selected skill</span>
        <button type="button" className="font-medium text-teal-800 disabled:opacity-40"
          disabled={!value.length} onClick={() => onChange([])}>Clear all</button>
      </div>
      <div className="max-h-64 overflow-y-auto">
        {!visible.length && <p className="p-2 text-stone-500">No matching skills</p>}
        {visible.map(group => <details key={group.name + Boolean(search)} open={!!search ||
          (!!group.all && value.includes(group.all)) || group.items.some(item => value.includes(item.label))}>
          <summary className="cursor-pointer rounded px-2 py-2 font-medium hover:bg-stone-100">
            {group.name} ({group.items.length})
          </summary>
          <div className="pl-3">
            {group.all && choice(group, group.all)}
            {group.items.map(item => choice(group, item.label))}
          </div>
        </details>)}
      </div>
    </div>
  </details>;
}

export default function PeopleWorkFilters({ values, onChange, error, options, optionsFailed }: {
  values: ProfileFilters;
  onChange: <K extends keyof ProfileFilters>(key: K, value: ProfileFilters[K]) => void;
  error: string;
  options: PeopleFilterOptions | null;
  optionsFailed: boolean;
}) {
  const wageOptions = options?.daily_wages.map(String);
  const formatWage = (value: string) => inr.format(Number(value));

  return <fieldset className="min-w-0 rounded-lg border border-stone-200 p-3">
    <legend className="px-1 text-sm font-semibold">Work &amp; preferences</legend>
    <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
      <label className="min-w-0"><span className="label mb-1 block">Preferred work</span>
        <SavedValueSelect label="Preferred work" placeholder="Any preferred work" value={values.preferred_work_exact}
          options={options?.preferred_work} loadFailed={optionsFailed} onChange={(value) => onChange("preferred_work_exact", value)} />
      </label>
      <div className="min-w-0"><span className="label mb-1 block">Skills</span>
        {options?.skill_groups?.length
          ? <SkillPicker groups={options.skill_groups} value={values.skill} onChange={value => onChange("skill", value)} />
          : <SavedValueSelect label="Skills" placeholder="Any skill" value={values.skill[0] || ""} options={options?.skills}
              loadFailed={optionsFailed} onChange={(value) => onChange("skill", value ? [value] : [])} />}
      </div>
      <label className="min-w-0"><span className="label mb-1 block">Willing to relocate</span>
        <select className={FIELD} value={values.willing_to_relocate} onChange={(event) => onChange("willing_to_relocate", event.target.value)}>
          <option value="">Any</option><option value="yes">Yes</option><option value="no">No</option><option value="unknown">Not recorded</option>
        </select>
      </label>
      <label className="min-w-0"><span className="label mb-1 block">Relocation boundary</span>
        <select className={FIELD} value={values.relocation_boundary} onChange={(event) => onChange("relocation_boundary", event.target.value)}>
          <option value="">Any</option><option value="local_only">Local only</option><option value="within_district">Within district</option>
          <option value="anywhere_in_state">Within state</option><option value="anywhere_in_india">Anywhere in India</option><option value="unknown">Unknown</option>
        </select>
      </label>
      <fieldset className="grid min-w-0 grid-cols-2 gap-2 sm:col-span-2">
        <legend className="label mb-1">Minimum daily wage asked (₹)</legend>
        <SavedValueSelect label="From daily wage in INR" placeholder="From any amount" value={values.daily_wage_min}
          options={wageOptions} loadFailed={optionsFailed} format={formatWage} onChange={(value) => onChange("daily_wage_min", value)} />
        <SavedValueSelect label="To daily wage in INR" placeholder="To any amount" value={values.daily_wage_max}
          options={wageOptions} loadFailed={optionsFailed} format={formatWage} onChange={(value) => onChange("daily_wage_max", value)} />
      </fieldset>
    </div>
    {error && <p className="mt-2 text-sm text-rose-700" role="alert">{error}</p>}
  </fieldset>;
}
