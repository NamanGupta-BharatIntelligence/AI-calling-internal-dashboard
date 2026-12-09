import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { COOKIE, readSession } from "@/lib/session";

// Everything except the login page, the login endpoint and Next's own assets needs a valid session cookie.
export async function proxy(req: NextRequest) {
  const secret = process.env.AUTH_SECRET;
  const { pathname } = req.nextUrl;
  const sid = await readSession(req.cookies.get(COOKIE)?.value, secret);
  if (sid) {
    if (pathname === "/login") return NextResponse.redirect(new URL("/", req.url));
    if (["/versions", "/campaigns", "/lines"].some((p) => pathname === p || pathname.startsWith(p + "/"))) {
      return NextResponse.redirect(new URL("/", req.url));
    }
    return NextResponse.next();
  }
  if (pathname === "/login") return NextResponse.next();
  if (pathname.startsWith("/api/")) return Response.json({ success: false, error: "Not signed in" }, { status: 401 });
  const to = req.nextUrl.clone();
  to.pathname = "/login";
  to.search = "";
  return NextResponse.redirect(to);
}

export const config = {
  matcher: ["/((?!api/login|_next/static|_next/image|favicon.ico).*)"],
};
