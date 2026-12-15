import type { ChangeEventHandler } from "react";

export type Gender = "" | "male" | "female";

export default function GenderSelect({ value, onChange }: {
  value: Gender;
  onChange: ChangeEventHandler<HTMLSelectElement>;
}) {
  return <label className="min-w-0">
    <span className="label mb-1 block">Gender</span>
    <select className="field block w-full" value={value} onChange={onChange}>
      <option value="">Any gender</option>
      <option value="male">Male</option>
      <option value="female">Female</option>
    </select>
  </label>;
}
