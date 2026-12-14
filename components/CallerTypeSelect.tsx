import type { ChangeEventHandler } from "react";

export type CallerType = "" | "employer" | "employee";

export default function CallerTypeSelect({ value, onChange }: {
  value: CallerType;
  onChange: ChangeEventHandler<HTMLSelectElement>;
}) {
  return <label className="min-w-0">
    <span className="label mb-1 block">Caller type</span>
    <select className="field block w-full" value={value} onChange={onChange}>
      <option value="">All callers</option>
      <option value="employer">Employers</option>
      <option value="employee">Employees / job seekers</option>
    </select>
  </label>;
}
