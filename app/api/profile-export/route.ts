import { forward, UUID } from "@/lib/backend";

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("profile") ?? "";
  if (!UUID.test(id)) {
    return Response.json({ success: false, error: "Invalid profile ID." }, { status: 400 });
  }
  return forward(`/profiles/${id}/export`, { method: "GET", download: true, signal: req.signal });
}
