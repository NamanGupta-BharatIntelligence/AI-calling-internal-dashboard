import { UUID, forward } from "@/lib/backend";

export async function PATCH(req: Request, ctx: RouteContext<"/api/telephony-lines/[id]">) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return Response.json({ success: false, error: "Bad line id" }, { status: 400 });
  return forward(`/telephony-lines/${id}`, { method: "PATCH", json: await req.json().catch(() => ({})) });
}
