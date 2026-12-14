import { SESSION_COOKIE } from "@/lib/auth/session";
import { redirectTo } from "@/lib/redirect";

export async function POST() {
  const res = redirectTo("/login");
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
