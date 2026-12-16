import { forward } from "@/lib/backend";

export async function GET(req: Request) {
  const name = new URL(req.url).searchParams.get("name") ?? "";
  if (!/^[a-z0-9_]{1,512}$/.test(name)) {
    return Response.json({ success: false, error: "Enter a template name using lowercase letters, digits or underscores." }, { status: 400 });
  }
  return forward(`/inbound-dashboard/whatsapp/templates/${name}`, { method: "GET" });
}

export async function POST(req: Request) {
  if (req.headers.get("Origin") !== new URL(req.url).origin) {
    return Response.json({ success: false, error: "Invalid request origin." }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  if (!body) return Response.json({ success: false, error: "Invalid WhatsApp send request." }, { status: 400 });
  return forward("/inbound-dashboard/whatsapp/template", { method: "POST", json: body });
}
