import { forward, UUID } from "@/lib/backend";

export async function GET(req: Request) {
  const query = new URL(req.url).searchParams;
  const profile = query.get("profile") ?? "";
  const card = query.get("card");
  const page = query.get("page") ?? "1";
  if (!UUID.test(profile) || (card !== null && !UUID.test(card)) || !/^[1-9]\d{0,5}$/.test(page)) {
    return Response.json({ success: false, error: "Invalid job card request." }, { status: 400 });
  }
  const base = `/inbound-dashboard/whatsapp/job-cards/${profile}`;
  const response = await forward(query.get("generated") === "1" ? `${base}/generated` : card ? `${base}/${card}/preview` : `${base}?page=${page}`, {
    method: "GET",
    signal: req.signal,
  });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function POST(req: Request) {
  if (req.headers.get("Origin") !== new URL(req.url).origin) {
    return Response.json({ success: false, error: "Invalid request origin." }, { status: 403 });
  }
  const form = await req.formData().catch(() => null);
  if (!form) {
    return Response.json({ success: false, error: "Invalid job card upload." }, { status: 400 });
  }
  const upstream = await forward("/inbound-dashboard/whatsapp/job-card", { method: "POST", form });
  upstream.headers.set("Cache-Control", "private, no-store");
  return upstream;
}
