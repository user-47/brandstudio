/**
 * Single-brand mode, for a studio link shared with a brand's own team.
 *
 * Env:
 *   BRAND_LOCK=<brand id>   the only brand this studio shows. No brand list, no onboarding, no
 *                           other brands, and the kit can't be edited or deleted here: it comes
 *                           from the brand's source (BRAND_SOURCE, see lib/brand/source.ts).
 *
 * No server-only imports: the middleware (edge) uses this too.
 */
const ID = /^[a-z0-9][a-z0-9-]{0,47}$/;

export function lockedBrand(): string | null {
  const id = process.env.BRAND_LOCK?.trim();
  return id && ID.test(id) ? id : null;
}

export type LockDecision = { redirect: string } | { status: number; error: string } | null;

const KIT_MANAGED = "This brand kit comes from the brand's own source. Change it there, then use Sync.";

/** What a locked studio does with a request; null lets it through. Paths exclude any basePath. */
export function lockDecision(pathname: string, method: string, lock: string | null = lockedBrand()): LockDecision {
  if (!lock) return null;
  const home = `/b/${lock}`;
  if (pathname === "/" || pathname === "/new" || pathname.startsWith("/new/")) return { redirect: home };
  const page = /^\/b\/([^/]+)/.exec(pathname);
  if (page) return page[1] === lock ? null : { redirect: home };

  if (pathname === "/api/brands" || pathname === "/api/brands/") return { status: 403, error: "This studio is set up for one brand." };
  const api = /^\/api\/brands\/([^/]+)(\/.*)?$/.exec(pathname);
  if (api) {
    if (api[1] !== lock) return { status: 404, error: "Not found" };
    const rest = api[2] ?? "";
    if (rest === "" && method !== "GET") return { status: 403, error: KIT_MANAGED };
  }
  return null;
}

export const KIT_MANAGED_MESSAGE = KIT_MANAGED;
