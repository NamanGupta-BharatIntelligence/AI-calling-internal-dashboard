import { forward } from "@/lib/backend";

export async function GET() { return forward("/campaigns", { method: "GET" }); }
