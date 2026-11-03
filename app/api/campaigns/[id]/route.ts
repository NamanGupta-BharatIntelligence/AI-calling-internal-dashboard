import { UUID, badId, forward } from "@/lib/backend";

export async function GET(_req: Request, ctx: RouteContext<"/api/campaigns/[id]">) {
  const { id } = await ctx.params;
  return UUID.test(id) ? forward(`/campaigns/${id}`, { method: "GET" }) : badId();
}
