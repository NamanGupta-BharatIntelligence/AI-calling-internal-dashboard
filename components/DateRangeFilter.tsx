"use client";

import { useId, useState } from "react";
import DateDropdown from "@/components/DateDropdown";

export type DateRange = { start: string; end: string };

const PRESETS = [{ label: "Today", days: 1 }, { label: "Last 7 days", days: 7 }, { label: "Last 30 days", days: 30 }, { label: "All time", days: 0 }];
const IST_DATE = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });

function dateRange(days: number): DateRange {
  if (!days) return { start: "", end: "" };
  const now = Date.now();
  return { start: IST_DATE.format(now - (days - 1) * 86_400_000), end: IST_DATE.format(now) };
}

const getToday = () => IST_DATE.format(Date.now());

export default function DateRangeFilter({ value, applied, onPreset, onChange, error }: {
  value: DateRange;
  applied: DateRange;
  onPreset: (range: DateRange) => void;
  onChange: (field: keyof DateRange, value: string) => void;
  error: string;
}) {
  const errorId = useId();
  const [preset, setPreset] = useState<{ days: number; range: DateRange } | null>(null);
  const settled = value.start === applied.start && value.end === applied.end;
  const activeDays = settled && !value.start && !value.end ? 0
    : settled && preset?.range.start === value.start && preset.range.end === value.end ? preset.days : null;

  return <fieldset className="min-w-0 rounded-xl border border-stone-200 bg-stone-50 px-3 pb-3 sm:px-4">
    <legend className="px-1 text-xs font-semibold">Date range (IST)</legend>
    <div className="flex flex-wrap items-end gap-x-6 gap-y-3 pt-1">
      <div className="flex flex-wrap gap-1.5 text-xs">
        {PRESETS.map(({ label, days }) => {
          const active = activeDays === days;
          return <button type="button" key={days} aria-pressed={active} onClick={() => {
            const range = dateRange(days);
            setPreset({ days, range });
            onPreset(range);
          }} className={`min-h-11 rounded-lg border px-3 font-medium ${active ? "border-teal-200 bg-teal-50 text-teal-900" : "border-stone-200 bg-white hover:border-stone-400"}`}>{label}</button>;
        })}
      </div>
      <div className="grid w-full grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:w-auto">
        <DateDropdown label="From" placeholder="Select start date" value={value.start} getToday={getToday} onChange={(date) => onChange("start", date)} />
        <DateDropdown label="To" placeholder="Select end date" value={value.end} getToday={getToday} onChange={(date) => onChange("end", date)} alignEnd errorId={error ? errorId : undefined} />
      </div>
    </div>
    {error && <p id={errorId} role="alert" className="mt-2 text-sm text-rose-700">{error}</p>}
  </fieldset>;
}
