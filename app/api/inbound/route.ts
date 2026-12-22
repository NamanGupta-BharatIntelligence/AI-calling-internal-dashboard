import { forward } from "@/lib/backend";

const APP_ID = "wage-map-in-82625987-95c1";
const ACTIONS = new Set([
  "exotel_analytics", "exotel_calls",
  "overview", "leaderboard", "people", "people_skills", "people_filter_options", "detail", "tags", "create_tag", "add_tag", "remove_tag",
  "matching_candidates", "caller_profiles", "set_profile_caller_type", "work_matches",
  "calls_summary", "calls_page", "calls_trends", "call_detail",
]);

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if ((body?.confirm_pairs || body?.export_pair || body?.export_first) && req.headers.get("Origin") !== new URL(req.url).origin) {
    return Response.json({ success: false, error: "Invalid match request." }, { status: 403 });
  }
  if (!body || typeof body !== "object" || !ACTIONS.has(body.action)) {
    return Response.json({ success: false, error: "Unsupported action" }, { status: 400 });
  }
  return forward("/inbound-dashboard", { method: "POST", json: { ...body, app_id: APP_ID } });
}
