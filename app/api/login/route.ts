import { NextResponse } from "next/server";
import { SESSION_COOKIE, SESSION_TTL, checkPassword, createSession, sessionSecret } from "@/lib/auth/session";

export async function POST(req: Request) {
  const form = await req.formData();
  const next = String(form.get("next") ?? "/");
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/";
  const url = new URL("/login", req.url);
  if (!sessionSecret() || !process.env.STUDIO_PASSWORD) {
    url.searchParams.set("error", "setup");
    return NextResponse.redirect(url, 303);
  }
  if (!(await checkPassword(String(form.get("password") ?? "")))) {
    url.searchParams.set("error", "1");
    if (safeNext !== "/") url.searchParams.set("next", safeNext);
    return NextResponse.redirect(url, 303);
  }
  const res = NextResponse.redirect(new URL(safeNext, req.url), 303);
  res.cookies.set(SESSION_COOKIE, await createSession(), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_TTL });
  return res;
}
