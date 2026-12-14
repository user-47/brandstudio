"use client";

import { useEffect, useState } from "react";
import { useBrand } from "@/components/studio/BrandContext";
import type { CustomLayout } from "@/lib/studio/custom";

/** One shared copy per brand, so every picker on the page agrees after a save. */
const cache = new Map<string, CustomLayout[]>();
const listeners = new Set<() => void>();

export async function refreshBrandLayouts(brand: string) {
  const r = await fetch(`/api/brands/${brand}/layouts`);
  if (!r.ok) return;
  cache.set(brand, (await r.json()).layouts ?? []);
  listeners.forEach((l) => l());
}

/** The brand's own layouts (made from designs on its inspiration board). */
export function useBrandLayouts(): CustomLayout[] {
  const { brand } = useBrand();
  const [, tick] = useState(0);
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    if (!cache.has(brand.id)) refreshBrandLayouts(brand.id);
    return () => void listeners.delete(l);
  }, [brand.id]);
  return cache.get(brand.id) ?? [];
}
