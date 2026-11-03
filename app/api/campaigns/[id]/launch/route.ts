import { UUID, badId, forward } from "@/lib/backend";

export async function POST(req: Request, ctx: RouteContext<"/api/campaigns/[id]/launch">) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return badId();
  return forward(`/campaigns/${id}/launch`, { method: "POST", json: await req.json().catch(() => ({})) });
}
