export const esc = (v: unknown) => String(v ?? "");
export const pretty = (k: string) => String(k).replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
export const blank = (v: unknown) =>
  v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length) ||
  (typeof v === "object" && v !== null && !Array.isArray(v) && !Object.keys(v).length);
export const fmt = (v: unknown) =>
  Array.isArray(v) ? v.join(", ") : typeof v === "object" && v !== null ? JSON.stringify(v) : String(v ?? "");
export const date = (v?: string | null) =>
  v ? new Date(v).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";
export const dateTime = (v?: string | null) =>
  v ? new Date(v).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
export const nf = (n: unknown) => Number(n || 0).toLocaleString("en-IN");
export const dur = (s: unknown) => {
  if (s === null || s === undefined || s === "") return "—";
  const n = Number(s);
  return n < 60 ? Math.round(n) + "s" : Math.floor(n / 60) + "m " + String(Math.round(n % 60)).padStart(2, "0") + "s";
};
export const hoursLabel = (h: unknown) => {
  if (h === null || h === undefined || h === "") return "—";
  const n = Number(h);
  if (n < 1 / 60) return "under 1 min";
  if (n < 1) return Math.round(n * 60) + " min";
  if (n < 24) return (Math.round(n * 10) / 10) + " h";
  return (Math.round((n / 24) * 10) / 10) + " days";
};
