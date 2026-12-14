"use client";

import { useEffect, useRef, useState } from "react";
import { loadAssets, type Assets } from "@/lib/studio/draw";
import type { Format } from "@/lib/studio/formats";

export interface LayoutOption<T extends string> {
  value: T;
  label: string;
  hint: string;
  /** Shows a "Trending" tag (from the creative-director skill's trends bank). */
  trend?: boolean;
}

/**
 * A layout picker that shows each layout as a live thumbnail: the design's own words and photo,
 * in the brand's colours, fonts and design style. Redraws shortly after the words change.
 */
export function LayoutPreviews<T extends string>({
  label,
  value,
  options,
  onChange,
  format,
  photos,
  render,
  deps,
}: {
  label: string;
  value: T;
  options: LayoutOption<T>[];
  onChange: (v: T) => void;
  format: Format;
  /** Asset keys the previews need (the design's photos). */
  photos: (string | undefined)[];
  render: (ctx: CanvasRenderingContext2D, layout: T, a: Assets) => void;
  /** Anything that changes the drawing (usually the draft). */
  deps: unknown;
}) {
  const refs = useRef<Record<string, HTMLCanvasElement | null>>({});
  const [assets, setAssets] = useState<Assets | null>(null);
  const photoKey = photos.filter(Boolean).join("|");
  const renderRef = useRef(render);
  renderRef.current = render;

  useEffect(() => {
    let live = true;
    loadAssets(photoKey ? photoKey.split("|") : [])
      .then((a) => live && setAssets(a))
      .catch(() => null);
    return () => {
      live = false;
    };
  }, [photoKey]);

  useEffect(() => {
    if (!assets) return;
    const t = setTimeout(() => {
      for (const o of options) {
        const cv = refs.current[o.value];
        if (!cv) continue;
        cv.width = format.w;
        cv.height = format.h;
        const ctx = cv.getContext("2d")!;
        ctx.clearRect(0, 0, cv.width, cv.height);
        try {
          renderRef.current(ctx, o.value, assets);
        } catch {
          // A preview that can't draw just stays blank; the main canvas reports problems.
        }
      }
    }, 250);
    return () => clearTimeout(t);
  }, [assets, deps, format, options]);

  const wide = format.w > format.h;
  return (
    <div className="space-y-1.5" role="radiogroup" aria-label={label}>
      <p className="text-[0.8rem] font-medium text-ink/80">{label}</p>
      <div className={`grid gap-2 ${wide ? "grid-cols-2" : "grid-cols-3"}`}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            title={o.hint}
            onClick={() => onChange(o.value)}
            className={`group rounded-xl p-1.5 text-left ring-1 transition-shadow ${value === o.value ? "bg-white ring-2 ring-champagne" : "bg-white/60 ring-ink/15 hover:ring-champagne/70"}`}
          >
            <span className="relative block">
              <canvas
                ref={(el) => void (refs.current[o.value] = el)}
                aria-hidden
                className="block w-full rounded-md bg-taupe/30"
                style={{ aspectRatio: `${format.w} / ${format.h}` }}
              />
              {o.trend && <span className="absolute left-1 top-1 rounded-full bg-ink/85 px-1.5 py-0.5 text-[0.58rem] font-semibold uppercase tracking-wide text-white">Trending</span>}
            </span>
            <span className="mt-1 block text-[0.74rem] font-medium leading-tight text-ink">{o.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
