export type Stat = { label: string; value: string; sub?: string };

export default function Stats({ items, cols = 6 }: { items: Stat[]; cols?: 4 | 6 }) {
  return (
    <div className={`stats cols-${cols}`}>
      {items.map((s) => (
        <div key={s.label}>
          <div className="label">{s.label}</div>
          <div className="text-[22px] font-semibold mt-1.5 tnum tracking-tight">{s.value}</div>
          {s.sub && <div className="text-[11.5px] muted mt-1 leading-snug">{s.sub}</div>}
        </div>
      ))}
    </div>
  );
}
