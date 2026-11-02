import { cookies } from "next/headers";
import { COOKIE, SESSION_HOURS, makeSession } from "@/lib/session";

// Checks the PIN in the `dashboard-auth` edge function (which also does the lockout), then sets the session cookie.
export async function POST(req: Request) {
  const secret = process.env.AUTH_SECRET, authUrl = process.env.DASHBOARD_AUTH_URL;
  if (!secret || !authUrl) return Response.json({ success: false, error: "Login is not configured (AUTH_SECRET, DASHBOARD_AUTH_URL)" }, { status: 500 });

  const { pin } = await req.json().catch(() => ({ pin: "" }));
  if (!/^\d{6}$/.test(String(pin))) return Response.json({ success: false, error: "Enter the 6-digit PIN" }, { status: 400 });

  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  let r: Response;
  try {
    r = await fetch(authUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "login", key: ip, pin }), cache: "no-store" });
  } catch {
    return Response.json({ success: false, error: "Login service unreachable" }, { status: 502 });
  }
  const j = await r.json().catch(() => ({}));
  if (r.status === 429) return Response.json({ success: false, error: `Too many wrong PINs. Try again in ${j.retry_after_min ?? 15} minutes.` }, { status: 429 });
  if (!r.ok || !j.success) {
    const left = typeof j.attempts_left === "number" ? ` ${j.attempts_left} attempt${j.attempts_left === 1 ? "" : "s"} left.` : "";
    return Response.json({ success: false, error: r.status === 401 ? `Wrong PIN.${left}` : j.error || "Login failed" }, { status: r.status === 401 ? 401 : 502 });
  }

  (await cookies()).set(COOKIE, await makeSession(secret), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_HOURS * 3600 });
  return Response.json({ success: true });
}
