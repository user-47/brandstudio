/**
 * Studio sessions: an HMAC-signed, expiring cookie. Web Crypto only, so it runs in middleware
 * (edge) and route handlers alike. Phase 1 has one shared password; accounts and workspaces
 * come with Supabase in Phase 2.
 *
 * Env:
 *   STUDIO_PASSWORD        the password to sign in
 *   STUDIO_SESSION_SECRET  random string, 32+ characters. Changing it signs everyone out.
 */
export const SESSION_COOKIE = "bs_session";
export const SESSION_TTL = 60 * 60 * 24 * 7; // 7 days

const enc = new TextEncoder();

const toB64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export function sessionSecret(): string | null {
  const s = process.env.STUDIO_SESSION_SECRET;
  return s && s.length >= 32 ? s : null;
}

async function hmacKey(secret: string) {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function createSession(user = "studio"): Promise<string> {
  const secret = sessionSecret();
  if (!secret) throw new Error("STUDIO_SESSION_SECRET is not set");
  const payload = toB64url(enc.encode(JSON.stringify({ u: user, exp: Math.floor(Date.now() / 1000) + SESSION_TTL })));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(payload)));
  return `${payload}.${toB64url(sig)}`;
}

/** Returns the session if the cookie is genuine and unexpired. */
export async function readSession(token: string | undefined): Promise<{ u: string; exp: number } | null> {
  const secret = sessionSecret();
  if (!secret || !token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), fromB64url(sig), enc.encode(payload));
    if (!ok) return null;
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload))) as { u: string; exp: number };
    if (typeof data.u !== "string" || typeof data.exp !== "number" || data.exp < Date.now() / 1000) return null;
    return data;
  } catch {
    return null;
  }
}

/** Constant-time password check (compares HMACs so lengths don't leak). */
export async function checkPassword(given: string): Promise<boolean> {
  const expected = process.env.STUDIO_PASSWORD;
  const secret = sessionSecret();
  if (!expected || !secret) return false;
  const key = await hmacKey(secret);
  const [a, b] = await Promise.all([crypto.subtle.sign("HMAC", key, enc.encode(given)), crypto.subtle.sign("HMAC", key, enc.encode(expected))]);
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
