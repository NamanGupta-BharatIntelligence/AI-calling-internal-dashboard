import { badId, forward, UUID } from "@/lib/backend";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return badId();
  const transcript = new URL(req.url).searchParams.has("transcript");
  const path = transcript ? "transcript" : "recording/audio";
  const result = await forward(`/match-calls/${id}/${path}`, {
    method: "GET", download: true, signal: req.signal,
  });
  if (!result.ok) return new Response(null, { status: result.status });
  if (transcript) {
    const { full_text, status } = await result.json();
    return Response.json({ full_text, status }, { headers: { "Cache-Control": "private, no-store" } });
  }
  return result;
}
