export const EMPTY_PROFILE_FILTERS = {
  willing_to_relocate: "", relocation_boundary: "", preferred_work_exact: "", skill: "",
  age_group: "", daily_wage_min: "", daily_wage_max: "", caller_status: "",
};

type ProfileFilters = typeof EMPTY_PROFILE_FILTERS;
export type PeopleFilterOptions = { skills: string[]; preferred_work: string[]; daily_wages: number[] };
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

export default function PeopleWorkFilters({ values, onChange, error, options, optionsFailed }: {
  values: ProfileFilters;
  onChange: (key: keyof ProfileFilters, value: string) => void;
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
      <label className="min-w-0"><span className="label mb-1 block">Skills</span>
        <SavedValueSelect label="Skills" placeholder="Any skill" value={values.skill} options={options?.skills}
          loadFailed={optionsFailed} onChange={(value) => onChange("skill", value)} />
      </label>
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
