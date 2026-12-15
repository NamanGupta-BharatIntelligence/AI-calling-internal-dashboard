"use client";

import { useId, useRef, useState } from "react";

const DATE_LABEL = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const MONTH_LABEL = new Intl.DateTimeFormat("en-IN", { month: "long", timeZone: "UTC" });
const MONTHS = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1).padStart(2, "0"),
  label: MONTH_LABEL.format(new Date(Date.UTC(2024, index, 1))),
}));

export default function DateDropdown({ label, placeholder, value, getToday, onChange, alignEnd, errorId }: {
  label: string;
  placeholder: string;
  value: string;
  getToday: () => string;
  onChange: (date: string) => void;
  alignEnd?: boolean;
  errorId?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [period, setPeriod] = useState<{ year: string; month: string } | null>(null);
  const prefix = period && Number(period.year) > 0 ? `${period.year.padStart(4, "0")}-${period.month}` : "";
  const monthEnd = prefix ? new Date(`${prefix}-01T00:00:00Z`) : null;
  monthEnd?.setUTCMonth(monthEnd.getUTCMonth() + 1, 0);

  const choose = (date: string) => {
    setPeriod(null);
    trigger.current?.focus();
    onChange(date);
  };

  return <div className="relative min-w-0" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setPeriod(null);
  }} onKeyDown={(event) => {
    if (period && event.key === "Escape") {
      event.stopPropagation();
      setPeriod(null);
      trigger.current?.focus();
    }
  }}>
    <span id={`${id}-label`} className="block text-xs text-stone-700">{label}</span>
    <button ref={trigger} type="button" className={`field mt-1 flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 text-left sm:min-w-40 ${errorId ? "!border-rose-500" : "hover:border-stone-400"}`}
      aria-labelledby={`${id}-label ${id}-value`} aria-expanded={Boolean(period)} aria-controls={period ? `${id}-options` : undefined}
      aria-describedby={errorId} onClick={() => {
        trigger.current?.focus();
        if (period) {
          setPeriod(null);
        } else {
          const [year, month] = (value || getToday()).split("-");
          setPeriod({ year, month });
        }
      }}>
      <span id={`${id}-value`} className={value ? "" : "muted"}>{value ? DATE_LABEL.format(new Date(`${value}T00:00:00Z`)) : placeholder}</span>
      <span aria-hidden="true" className={`size-2 shrink-0 border-b border-r border-stone-500 ${period ? "-rotate-[135deg]" : "rotate-45"}`} />
    </button>
    {period && <div id={`${id}-options`} data-date-options role="group" aria-labelledby={`${id}-label`} className={`absolute z-20 mt-1 w-60 max-w-[calc(100vw-4rem)] space-y-3 rounded-lg border border-stone-200 bg-white p-3 shadow-lg ${alignEnd ? "right-0" : "left-0"}`}>
      <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-2">
        <label className="text-xs muted">Month
          <select className="field mt-1 block w-full" value={period.month} onChange={(event) => setPeriod({ ...period, month: event.target.value })}>
            {MONTHS.map((month) => <option key={month.value} value={month.value}>{month.label}</option>)}
          </select>
        </label>
        <label className="text-xs muted">Year
          <input className="field mt-1 block w-full" inputMode="numeric" maxLength={4} value={period.year}
            onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
            onChange={(event) => setPeriod({ ...period, year: event.target.value.replace(/\D/g, "") })} />
        </label>
      </div>
      <label className="block text-xs muted">Day
        <select className="field mt-1 block w-full" value={value.startsWith(`${prefix}-`) ? value.slice(-2) : ""} disabled={!monthEnd}
          onChange={(event) => choose(`${prefix}-${event.target.value}`)}>
          <option value="" disabled>Select day</option>
          {Array.from({ length: monthEnd?.getUTCDate() ?? 0 }, (_, index) => {
            const day = index + 1;
            return <option key={day} value={String(day).padStart(2, "0")}>{day}</option>;
          })}
        </select>
      </label>
      {value && <button type="button" className="btn btn-ghost w-full" onClick={() => choose("")}>Clear date</button>}
    </div>}
  </div>;
}
