import type { Photo } from "./draw";

/**
 * The brand the studio is working on, set by the brand layout before any tool renders. Drafts
 * are saved per brand, and template defaults get the brand's handle, site and photos instead of
 * placeholders.
 */
export interface Scope {
  id: string;
  handle: string;
  site: string;
  photos: string[];
}

let scope: Scope = { id: "default", handle: "@yourbrand", site: "yourbrand.com", photos: [] };

export function setScope(next: Scope) {
  scope = next;
}
export const currentScope = () => scope;

/** localStorage key for a studio draft, per brand. */
export const studioKey = (key: string) => `brand-studio:${scope.id}:${key}`;

const PHOTO_KEYS = new Set(["photo", "photoA", "photoB", "inset"]);

/** A template's defaults with the brand's handle, site and library photos filled in. */
export function brandify<T>(value: T): T {
  let n = 0;
  const nextPhoto = (): Photo | null => {
    const src = scope.photos[n++ % Math.max(1, scope.photos.length)];
    return src ? { src, x: 0.5, y: 0.5, zoom: 1 } : null;
  };
  const walk = (v: unknown, key?: string): unknown => {
    if (typeof v === "string") return v.replace(/@yourbrand/g, scope.handle).replace(/yourbrand\.com/g, scope.site);
    if (v === null && key && PHOTO_KEYS.has(key) && key !== "inset") return nextPhoto();
    if (Array.isArray(v)) return v.map((x) => walk(x));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)]));
    return v;
  };
  return walk(value) as T;
}

/** App path inside the current brand, e.g. brandPath("/carousel") → /b/acme/carousel. */
export const brandPath = (p = "") => `/b/${scope.id}${p}`;
