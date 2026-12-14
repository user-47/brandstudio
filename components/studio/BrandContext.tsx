"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { StudioTheme } from "@/lib/brand/theme";
import type { MediaItem } from "@/lib/brand/store";
import { applyTheme } from "@/lib/studio/draw";
import { setScope } from "@/lib/studio/scope";

export interface BrandSummary {
  id: string;
  name: string;
  handle: string;
  site: string;
  status: "draft" | "approved";
  /** Proposed claims that must be reviewed before export. */
  claimsToReview: number;
  theme: StudioTheme;
  /** Single-brand mode (BRAND_LOCK): no way back to a brand list. */
  locked?: boolean;
}

interface Ctx {
  brand: BrandSummary;
  media: MediaItem[];
  refreshMedia: () => Promise<void>;
}

const BrandCtx = createContext<Ctx | null>(null);

export const useBrand = () => {
  const c = useContext(BrandCtx);
  if (!c) throw new Error("useBrand outside a brand");
  return c;
};

/** The brand's media library (photos found on their site plus uploads). */
export const useLibrary = () => useContext(BrandCtx)?.media ?? [];

/**
 * Makes one brand the studio's subject: applies its canvas theme, scopes saved drafts to it and
 * shares its media library. The theme is applied during render (it's idempotent) so it's in
 * place before any child effect draws a canvas.
 */
export function BrandProvider({ brand, initialMedia, children }: { brand: BrandSummary; initialMedia: MediaItem[]; children: React.ReactNode }) {
  const [media, setMedia] = useState(initialMedia);
  useMemo(() => {
    applyTheme(brand.theme);
    setScope({ id: brand.id, handle: brand.handle, site: brand.site, photos: initialMedia.slice(0, 6).map((m) => m.src) });
  }, [brand, initialMedia]);

  useEffect(() => setMedia(initialMedia), [initialMedia]);

  const value = useMemo<Ctx>(
    () => ({
      brand,
      media,
      refreshMedia: async () => {
        const r = await fetch(`/api/brands/${brand.id}/media`);
        if (r.ok) setMedia((await r.json()).media);
      },
    }),
    [brand, media],
  );
  return <BrandCtx.Provider value={value}>{children}</BrandCtx.Provider>;
}
