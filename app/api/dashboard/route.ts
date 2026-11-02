// Server-side proxy: keeps the edge function URL out of the browser bundle.
const ALLOWED = new Set(["list", "detail", "insights", "experiments", "prompt", "versions", "outcomes"]);

export async function POST(req: Request) {
  const url = process.env.DASHBOARD_API_URL;
  if (!url) return Response.json({ success: false, error: "DASHBOARD_API_URL is not set" }, { status: 500 });

  const body = await req.json().catch(() => ({}));
  if (!ALLOWED.has(body?.action ?? "list")) {
    return Response.json({ success: false, error: "Unsupported action" }, { status: 400 });
  }

  try {
    const upstream = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const data = await upstream.json().catch(() => ({ success: false, error: `Upstream ${upstream.status}` }));
    return Response.json(data, { status: upstream.status });
  } catch (e) {
    return Response.json({ success: false, error: e instanceof Error ? e.message : "Upstream unreachable" }, { status: 502 });
  }
}
