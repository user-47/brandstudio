import { NextResponse } from "next/server";

/**
 * A redirect with a path-only Location, so the browser stays on the host it used. Behind a
 * proxy (Render, any load balancer) the server sees its own address as localhost:<port>, so
 * building an absolute URL from req.url would send people there.
 */
export function redirectTo(path: string, status: 303 | 307 = 303) {
  return new NextResponse(null, { status, headers: { location: path } });
}
