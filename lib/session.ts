// Login session: a signed cookie `sid.expiry.signature`. Signed with AUTH_SECRET (HMAC-SHA256, Web Crypto,
// so it works in both the proxy and route handlers). Rotating AUTH_SECRET logs everyone out.
export const COOKIE = "wm_session";
export const SESSION_HOURS = 24 * 30;

const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

async function sign(data: string, secret: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function makeSession(secret: string) {
  const sid = crypto.randomUUID();
  const exp = Date.now() + SESSION_HOURS * 3600_000;
  const body = `${sid}.${exp}`;
  return `${body}.${await sign(body, secret)}`;
}

// Returns the session id when the cookie is valid and unexpired, otherwise null.
export async function readSession(value: string | undefined, secret: string | undefined) {
  if (!value || !secret) return null;
  const [sid, exp, sig] = value.split(".");
  if (!sid || !exp || !sig || Number(exp) < Date.now()) return null;
  return same(sig, await sign(`${sid}.${exp}`, secret)) ? sid : null;
}
