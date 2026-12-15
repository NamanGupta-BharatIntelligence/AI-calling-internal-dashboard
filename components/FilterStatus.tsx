import { useEffect, useRef, type KeyboardEvent } from "react";
import type { DateRange } from "@/components/DateRangeFilter";

export function submitFiltersOnEnter(event: KeyboardEvent<HTMLFormElement>) {
  const target = event.target;
  if (event.key !== "Enter" || event.defaultPrevented || event.nativeEvent.isComposing ||
      !(target instanceof HTMLElement) || !target.matches("input, select") || target.closest("[data-date-options]")) return;
  event.preventDefault();
  if (!event.repeat) event.currentTarget.requestSubmit();
}

export function useAutoApplyFilters(draft: object, pending: boolean, delay = 0) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!pending) return;
    const timeout = window.setTimeout(() => form.current?.requestSubmit(), delay);
    return () => window.clearTimeout(timeout);
  }, [draft, pending, delay]);
  return form;
}

export function dateFilterLabel({ start, end }: DateRange) {
  return start && end ? `Date · ${start} to ${end}` : start ? `From ${start}` : end ? `Through ${end}` : "";
}

export default function FilterStatus({ applied, pending, applying = false, staged = [] }: {
  applied: string[];
  pending: boolean;
  applying?: boolean;
  staged?: string[];
}) {
  return <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-xs" role="status">
    <span className="font-bold text-black">{applying || pending ? "Updating filters…" : applied.length ? "Applied filters" : "All results"}</span>
    {pending && staged.map((label) => <span key={label} className="max-w-full break-words rounded-md border border-amber-300 bg-amber-50 px-2 py-1 font-semibold text-black">{label}</span>)}
    {pending && applied.length > 0 && <span className="font-semibold text-black">Currently applied</span>}
    {applied.map((label) => <span key={label} className="max-w-full break-words rounded-md border border-teal-200 bg-teal-50 px-2 py-1 font-semibold text-black">{label}</span>)}
  </div>;
}
