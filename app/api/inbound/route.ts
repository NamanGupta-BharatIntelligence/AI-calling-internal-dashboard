import { forward } from "@/lib/backend";

const APP_ID = "wage-map-in-82625987-95c1";
const ACTIONS = new Set([
  "overview", "leaderboard", "people", "detail", "tags", "create_tag", "add_tag", "remove_tag",
  "calls_summary", "calls_page", "calls_trends", "call_detail",
]);

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || !ACTIONS.has(body.action)) {
    return Response.json({ success: false, error: "Unsupported action" }, { status: 400 });
  }
  return forward("/inbound-dashboard", { method: "POST", json: { ...body, app_id: APP_ID } });
}
