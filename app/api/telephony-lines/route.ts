import { forward } from "@/lib/backend";

export async function GET() { return forward("/telephony-lines", { method: "GET" }); }

export async function POST(req: Request) {
  return forward("/telephony-lines", { method: "POST", json: await req.json().catch(() => ({})) });
}
