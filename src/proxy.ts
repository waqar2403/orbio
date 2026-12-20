import { NextResponse, type NextRequest } from "next/server";
import { authEnabled, readSession, SESSION_COOKIE } from "@/lib/session";

// The app needs a login. The home page, the login page, auth routes, the status page and static files stay public.
export function proxy(req: NextRequest) {
  if (!authEnabled() || req.nextUrl.pathname === "/api/health") return NextResponse.next();
  const session = readSession(req.cookies.get(SESSION_COOKIE)?.value);
  const { pathname, search } = req.nextUrl;
  if (pathname === "/login") return session ? NextResponse.redirect(new URL("/dashboard", req.url)) : NextResponse.next();
  if (session) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Log in to continue." }, { status: 401 });
  const login = new URL("/login", req.url);
  login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/login", "/dashboard/:path*", "/runs/:path*", "/planner/:path*", "/settings/:path*", "/research/:path*", "/api/((?!auth/).*)"],
};
