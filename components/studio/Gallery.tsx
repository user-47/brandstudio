"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useBrand, useLibrary } from "@/components/studio/BrandContext";
import { STYLES } from "@/lib/brand/styles";
import { applyTheme, checkContrast, loadAssets, type Photo } from "@/lib/studio/draw";
import { specimens } from "@/lib/studio/gallery";
import { withStyle } from "@/lib/studio/style";

/**
 * Dev-only design gallery: every specimen (slide kind, variant, thumbnail layout) in every design
 * style, with the live contrast check. Used by the creative-director skill and by
 * `npm run gallery -- <brand>` (scripts/shoot-gallery.mjs), which reads the canvases below.
 */
export function Gallery() {
  const { brand } = useBrand();
  const library = useLibrary();
  const refs = useRef<Record<string, HTMLCanvasElement | null>>({});
  const [issues, setIssues] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const items = useMemo(() => {
    const photos: (Photo | null)[] = library.slice(0, 6).map((m) => ({ src: m.src, x: 0.5, y: 0.5, zoom: 1 }));
    return specimens(photos.length ? photos : [null], brand.handle);
  }, [library, brand.handle]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const a = await loadAssets(items.flatMap((s) => s.photos));
      if (cancelled) return;
      const found: string[] = [];
      const warned: string[] = [];
      applyTheme(brand.theme);
      for (const st of STYLES) {
        for (const s of items) {
          const cv = refs.current[`${st.id}:${s.id}`];
          if (!cv) continue;
          cv.width = s.format.w;
          cv.height = s.format.h;
          const ctx = cv.getContext("2d")!;
          ctx.clearRect(0, 0, cv.width, cv.height);
          const { result, issues: is } = checkContrast(() => withStyle(st.id, () => s.draw(ctx, a)));
          for (const x of is) found.push(`${st.id} · ${s.id}: "${x.text}" ${x.ratio}:1 (needs ${x.need}:1)`);
          for (const w of result) warned.push(`${st.id} · ${s.id}: ${w}`);
        }
      }
      applyTheme(brand.theme);
      setIssues(found);
      setWarnings(warned);
      setDone(true);
    })();
    return () => {
      cancelled = true;
      applyTheme(brand.theme);
    };
  }, [items, brand.theme]);

  return (
    <div className="space-y-8 pb-16" data-gallery={done ? "done" : "rendering"}>
      <div>
        <h1 className="display text-3xl">Design gallery</h1>
        <p className="mt-2 text-ink/70">
          Every slide kind, layout and thumbnail in every design style, with {brand.name}&rsquo;s colours, fonts and photos. This brand uses <strong>{STYLES.find((s) => s.id === brand.theme.style)?.label}</strong>. Dev only.
        </p>
      </div>
      <section aria-label="Contrast check" className="rounded-sheet bg-white/70 p-4 text-[0.85rem] ring-1 ring-rule">
        <p className="font-medium">{!done ? "Rendering…" : issues.length ? `${issues.length} contrast issue${issues.length === 1 ? "" : "s"}` : "No contrast issues"}</p>
        {issues.length > 0 && (
          <ul id="gallery-issues" className="mt-2 list-disc space-y-0.5 pl-5 text-alert">
            {issues.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        )}
        {warnings.length > 0 && (
          <>
            <p className="mt-3 font-medium">
              {warnings.length} template warning{warnings.length === 1 ? "" : "s"} <span className="font-normal text-stone">(what the studio would show the user)</span>
            </p>
            <ul id="gallery-warnings" className="mt-2 list-disc space-y-0.5 pl-5 text-ink/80">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </>
        )}
      </section>
      {STYLES.map((st) => (
        <section key={st.id} data-style={st.id} className="space-y-2">
          <h2 className="text-lg font-medium">
            {st.label} <span className="text-[0.8rem] font-normal text-stone">{st.hint}</span>
          </h2>
          <div className="flex flex-wrap gap-3">
            {items.map((s) => (
              <figure key={s.id} className="space-y-1">
                <canvas
                  ref={(el) => void (refs.current[`${st.id}:${s.id}`] = el)}
                  data-specimen={`${st.id}--${s.id}`}
                  className="rounded-md bg-taupe/30 shadow-tile"
                  style={{ height: 300, width: Math.round((300 * s.format.w) / s.format.h) }}
                />
                <figcaption className="text-[0.72rem] text-stone">{s.label}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
