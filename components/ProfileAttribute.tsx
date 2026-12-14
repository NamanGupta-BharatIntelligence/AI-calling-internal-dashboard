import { date, fmt, pretty } from "@/lib/format";

function readValue(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const text = value.trimStart();
  if (!text.startsWith("{") && !text.startsWith("[")) return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function hasValue(value: unknown): boolean {
  if (typeof value === "string") return value.trim() !== "";
  if (value && typeof value === "object") return Object.values(value).some(hasValue);
  return value !== null && value !== undefined;
}

function hasDetails(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasDetails);
  return value !== null && typeof value === "object";
}

function displayValue(value: unknown) {
  return typeof value === "boolean" ? (value ? "Yes" : "No") : fmt(value);
}

function AttributeValue({ value }: { value: unknown }) {
  if (Array.isArray(value)) {
    const entries = value.filter(hasValue);
    if (!entries.some(hasDetails)) return entries.map(displayValue).join(", ");

    return <ol className="list-decimal space-y-2 pl-5">
      {entries.map((entry, index) => <li key={index} className="rounded-md border border-stone-200 bg-white p-3">
        <AttributeValue value={entry} />
      </li>)}
    </ol>;
  }

  if (value && typeof value === "object") {
    return <dl className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
      {Object.entries(value).filter(([, entry]) => hasValue(entry)).map(([key, entry]) => (
        <div key={key} className={hasDetails(entry) ? "min-w-0 sm:col-span-2" : "min-w-0"}>
          <dt className="label">{pretty(key)}</dt>
          <dd className="mt-1"><AttributeValue value={key === "outcome" && typeof entry === "string" ? pretty(entry) : entry} /></dd>
        </div>
      ))}
    </dl>;
  }

  return displayValue(value);
}

export default function ProfileAttribute({ name, value, source }: {
  name: string;
  value: unknown;
  source?: { experiment?: string | null; at?: string | null };
}) {
  const attribute = readValue(value);
  if (!hasValue(attribute)) return null;
  const structured = hasDetails(attribute);

  return <div className={`detail-cell min-w-0 ${structured ? "col-span-full" : ""}`}>
    <div className={structured ? "text-sm font-semibold" : "label"}>{pretty(name)}</div>
    <div className="mt-1 text-sm font-semibold break-words text-stone-800"><AttributeValue value={attribute} /></div>
    <div className="mt-1 text-[10px] text-stone-400">{source ? `${source.experiment || "import"} · ${date(source.at)}` : "from import"}</div>
  </div>;
}
