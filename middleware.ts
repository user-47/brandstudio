import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, readSession } from "@/lib/auth/session";

/** Reachable without a session. */
const OPEN = new Set(["/login", "/api/login", "/api/logout"]);

/** Everything in Brand Studio is private: client material, keys and drafts. */
export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  let res: NextResponse;
  if (OPEN.has(pathname) || (await readSession(req.cookies.get(SESSION_COOKIE)?.value))) {
    res = NextResponse.next();
  } else if (pathname.startsWith("/api/")) {
    res = NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  } else {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
    res = NextResponse.redirect(url);
  }
  res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export const config = { matcher: ["/((?!_next/|favicon.ico).*)"] };
