import { forward } from "@/lib/backend";

export async function POST(req: Request) {
  if (req.headers.get("Origin") !== new URL(req.url).origin) {
    return Response.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  if (!body?.worker_card_key || !body.job_card_id) {
    return Response.json({ error: "Missing campaign card." }, { status: 400 });
  }
  const response = await forward("/inbound-dashboard/whatsapp/campaign-items", {method: "POST", json: body});
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
