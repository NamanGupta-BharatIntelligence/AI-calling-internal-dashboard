"use client";

function pageItems(current: number, total: number): (number | "ellipsis-start" | "ellipsis-end")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  const items: (number | "ellipsis-start" | "ellipsis-end")[] = [1];
  if (start > 2) items.push("ellipsis-start");
  for (let n = start; n <= end; n++) items.push(n);
  if (end < total - 1) items.push("ellipsis-end");
  items.push(total);
  return items;
}

export default function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (page: number) => void }) {
  if (totalPages <= 1) return <div className="text-xs muted">Page 1 of 1</div>;
  return <nav className="flex flex-wrap items-center justify-between gap-3" aria-label="Pagination">
    <span className="text-xs muted">Page {page} of {totalPages}</span>
    <div className="flex flex-wrap items-center gap-1">
      <button type="button" className="btn btn-ghost" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page">Previous</button>
      {pageItems(page, totalPages).map((item) => typeof item === "number" ? (
        <button type="button" key={item} className={`min-w-9 h-9 rounded-lg text-sm font-medium ${page === item ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-100"}`} onClick={() => onChange(item)} aria-label={`Page ${item}`} aria-current={page === item ? "page" : undefined}>{item}</button>
      ) : <span key={item} className="px-1 text-sm muted" aria-hidden="true">…</span>)}
      <button type="button" className="btn btn-ghost" disabled={page >= totalPages} onClick={() => onChange(page + 1)} aria-label="Next page">Next</button>
    </div>
  </nav>;
}
