export default function ProfileCompletionBadge({ value }: { value: boolean | null | undefined }) {
  if (value === true) return <span className="chip bg-teal-50 text-teal-800">Complete</span>;
  if (value === false) return <span className="chip bg-amber-50 text-amber-900">Incomplete</span>;
  return <span className="chip bg-stone-100 text-stone-700">Not recorded</span>;
}
