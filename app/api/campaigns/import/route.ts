import { forward } from "@/lib/backend";

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  if (!form) return Response.json({ success: false, error: "Expected a multipart form" }, { status: 400 });
  return forward("/campaigns/import", { method: "POST", form });
}
