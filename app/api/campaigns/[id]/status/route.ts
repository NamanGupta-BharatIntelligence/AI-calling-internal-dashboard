import { UUID, badId, forward } from "@/lib/backend";

export async function PUT(req: Request, ctx: RouteContext<"/api/campaigns/[id]/status">) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return badId();
  return forward(`/campaigns/${id}/status`, { method: "PUT", json: await req.json().catch(() => ({})) });
}
