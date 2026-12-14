/**
 * Google Fonts: the studio loads every brand font from the CSS2 API at runtime. Static families
 * reject weights they don't have, so we try the full range first and fall back.
 */
const WEIGHT_SETS = ["ital,wght@0,400;0,500;0,600;0,700;0,800", "wght@400;500;600;700", "wght@400;700", "wght@400", ""];

export const googleCssUrl = (family: string, axes: string) =>
  `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, "+")}${axes ? `:${axes}` : ""}&display=swap`;

const cache = new Map<string, Promise<string | null>>();

/** A working CSS URL for the family, or null if Google Fonts doesn't have it. Server-side only. */
export function resolveGoogleFont(family: string): Promise<string | null> {
  const key = family.trim().toLowerCase();
  if (!/^[a-z0-9 \-]{2,60}$/i.test(family.trim())) return Promise.resolve(null);
  if (!cache.has(key)) {
    cache.set(
      key,
      (async () => {
        for (const axes of WEIGHT_SETS) {
          const url = googleCssUrl(family.trim(), axes);
          const r = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130 Safari/537.36" } }).catch(() => null);
          if (r?.ok) return url;
        }
        return null;
      })().then((u) => {
        if (!u) cache.delete(key);
        return u;
      }),
    );
  }
  return cache.get(key)!;
}

/** Same-origin URL the browser loads (redirects to the working Google CSS). */
export const fontHref = (family: string) => `/api/fonts?family=${encodeURIComponent(family)}`;
