import { SESSION_COOKIE, SESSION_TTL, checkPassword, createSession, sessionSecret } from "@/lib/auth/session";
import { redirectTo } from "@/lib/redirect";

export async function POST(req: Request) {
  const form = await req.formData();
  const next = String(form.get("next") ?? "/");
  const safeNext = next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
  if (!sessionSecret() || !process.env.STUDIO_PASSWORD) return redirectTo("/login?error=setup");
  if (!(await checkPassword(String(form.get("password") ?? "")))) {
    const params = new URLSearchParams({ error: "1" });
    if (safeNext !== "/") params.set("next", safeNext);
    return redirectTo(`/login?${params}`);
  }
  const res = redirectTo(safeNext);
  res.cookies.set(SESSION_COOKIE, await createSession(), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_TTL });
  return res;
}
