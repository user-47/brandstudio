"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useBrand, useLibrary } from "@/components/studio/BrandContext";
import { refreshBrandLayouts } from "@/components/studio/useBrandLayouts";
import { STYLES } from "@/lib/brand/styles";
import { photoCount, type CustomLayout } from "@/lib/studio/custom";
import { loadAssets, type Photo } from "@/lib/studio/draw";
import { FORMATS } from "@/lib/studio/formats";
import { applyLayoutToCarousel, applyLayoutToThumbnail, applyToCarousel, applyToThumbnail, isCoverMatch, slideFromLayout, slideFromMatch, textVariantOf, type InspirationItem } from "@/lib/studio/reference";
import { brandPath, brandify, studioKey } from "@/lib/studio/scope";
import { withStyle } from "@/lib/studio/style";
import { carouselDefaults, renderSlide, slidePhotos, type CarouselDraft, type Slide } from "@/lib/studio/templates/carousel";
import { TEXT_VARIANTS } from "@/lib/studio/templates/slides";
import { renderThumbnail, thumbnailDefaults, type ThumbnailDraft } from "@/lib/studio/templates/thumbnail";

const COVER_LABEL: Record<ThumbnailDraft["layout"], string> = { left: "Left", bottom: "Bottom", split: "Split panel", framed: "Framed", type: "Type only", custom: "Your layout" };

/** Shrinks an image to at most `max` px on its longest side, as a JPEG, so it fits the model's 5 MB limit. */
async function shrink(file: File, max = 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't read that image."))), "image/jpeg", 0.88));
}

function readDraft<T extends object>(key: string, defaults: T): T {
  try {
    const saved = localStorage.getItem(studioKey(key));
    if (saved) return { ...defaults, ...JSON.parse(saved) };
  } catch {}
  return brandify(defaults);
}

/**
 * The inspiration board: designs the brand likes. Each upload becomes a new layout modelled on
 * the design (lib/studio/custom.ts) and is also matched to the nearest built-in layout. Both are
 * shown rebuilt in this brand; the new layout can be saved to the brand's layouts. The board also
 * steers the idea engine's layout choices.
 */
export function Inspiration() {
  const { brand } = useBrand();
  const router = useRouter();
  const library = useLibrary();
  const [items, setItems] = useState<InspirationItem[] | null>(null);
  const [pending, setPending] = useState<string[]>([]);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const photos: (Photo | null)[] = [0, 1, 2].map((i) => (library[i] ? { src: library[i].src, x: 0.5, y: 0.5, zoom: 1 } : null));

  useEffect(() => {
    fetch(`/api/brands/${brand.id}/inspiration`)
      .then((r) => r.json())
      .then((j) => setItems(j.items ?? []))
      .catch(() => setItems([]));
  }, [brand.id]);

  const replace = (it: InspirationItem) => setItems((cur) => (cur ?? []).map((x) => (x.id === it.id ? it : x)));

  async function add(files: FileList | null) {
    if (!files?.length) return;
    setError("");
    for (const f of Array.from(files).slice(0, 6)) {
      setPending((p) => [...p, f.name]);
      try {
        const form = new FormData();
        form.set("file", await shrink(f), f.name.replace(/\.[^.]+$/, ".jpg"));
        const r = await fetch(`/api/brands/${brand.id}/inspiration`, { method: "POST", body: form });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error ?? "Couldn't read that design.");
        setItems((cur) => [j.item, ...(cur ?? [])]);
      } catch (e) {
        setError(`${f.name}: ${e instanceof Error ? e.message : "Couldn't read that design."}`);
      } finally {
        setPending((p) => p.filter((n) => n !== f.name));
      }
    }
    if (input.current) input.current.value = "";
  }

  async function remove(id: string) {
    const r = await fetch(`/api/brands/${brand.id}/inspiration?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (r.ok) setItems((await r.json()).items);
  }

  /** Saves the item's new layout to the brand (once) and returns it. */
  async function saveLayout(it: InspirationItem): Promise<CustomLayout | null> {
    if (!it.layout) return null;
    if (it.layoutId) {
      const r = await fetch(`/api/brands/${brand.id}/layouts`);
      const found = ((await r.json()).layouts as CustomLayout[]).find((l) => l.id === it.layoutId);
      if (found) return found;
    }
    const r = await fetch(`/api/brands/${brand.id}/layouts`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: it.layout.name, spec: it.layout, from: it.id }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      setError(j.error ?? "Couldn't save the layout.");
      return null;
    }
    replace({ ...it, layoutId: j.layout.id });
    await refreshBrandLayouts(brand.id);
    return j.layout;
  }

  async function newLayoutTo(it: InspirationItem, where: "carousel" | "thumbnail") {
    const layout = await saveLayout(it);
    if (!layout) return;
    if (where === "carousel") localStorage.setItem(studioKey("carousel"), JSON.stringify(applyLayoutToCarousel(readDraft("carousel", carouselDefaults), layout, photos)));
    else localStorage.setItem(studioKey("thumbnail"), JSON.stringify(applyLayoutToThumbnail(readDraft("thumbnail", thumbnailDefaults), layout, photos)));
    router.push(brandPath(where === "carousel" ? "/carousel" : "/thumbnails"));
  }

  function nearestTo(it: InspirationItem, where: "carousel" | "thumbnail") {
    if (where === "carousel") localStorage.setItem(studioKey("carousel"), JSON.stringify(applyToCarousel(readDraft<CarouselDraft>("carousel", carouselDefaults), it.match, photos[0])));
    else {
      const d = readDraft<ThumbnailDraft>("thumbnail", thumbnailDefaults);
      localStorage.setItem(studioKey("thumbnail"), JSON.stringify(applyToThumbnail({ ...d, photo: d.photo ?? photos[0] }, it.match)));
    }
    router.push(brandPath(where === "carousel" ? "/carousel" : "/thumbnails"));
  }

  async function retry(it: InspirationItem, note: string) {
    const r = await fetch(`/api/brands/${brand.id}/inspiration/${encodeURIComponent(it.id)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ note }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error ?? "Couldn't make a new layout.");
    replace(j.item);
  }

  return (
    <div className="max-w-7xl space-y-8 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-3xl md:text-4xl">Inspiration</h1>
          <p className="mt-2 max-w-2xl text-ink/70">
            Upload a design you like: a carousel slide, a post or a thumbnail. Claude turns it into a <strong>new layout</strong> for {brand.name}, drawn in the brand&rsquo;s colours, fonts, photos and
            style, and also shows the closest built-in layout. Only the structure is borrowed, never the artwork or words. Saved layouts appear in every layout picker.
          </p>
        </div>
        <div>
          <input ref={input} type="file" accept="image/*" multiple className="sr-only" id="inspiration-upload" onChange={(e) => add(e.target.files)} />
          <label htmlFor="inspiration-upload" className="btn btn-primary cursor-pointer">
            Upload a design
          </label>
        </div>
      </div>

      <div
        className="rounded-sheet border-2 border-dashed border-ink/15 p-6 text-center text-[0.85rem] text-stone"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          add(e.dataTransfer.files);
        }}
      >
        Or drop screenshots here. Up to 6 at a time; each takes about a minute.
      </div>

      {error && <p className="rounded-xl bg-alert/10 px-4 py-3 text-[0.85rem] text-alert ring-1 ring-alert/20">{error}</p>}

      {pending.map((n) => (
        <div key={n} className="rounded-sheet bg-white/70 p-5 text-[0.88rem] ring-1 ring-rule">
          Reading <strong>{n}</strong> and building a layout from it…
        </div>
      ))}

      {items === null ? (
        <p className="text-stone">Loading…</p>
      ) : items.length === 0 && !pending.length ? (
        <p className="text-stone">Nothing here yet. Screenshots of posts you admire work best, from any brand or creator.</p>
      ) : (
        <ul className="space-y-6">
          {items.map((it) => (
            <li key={it.id}>
              <Card
                item={it}
                photos={photos}
                handle={brand.handle}
                onSave={() => saveLayout(it)}
                onNew={(w) => newLayoutTo(it, w)}
                onNearest={(w) => nearestTo(it, w)}
                onRetry={(note) => retry(it, note)}
                onRemove={() => remove(it.id)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Draws one slide (or cover) into a canvas, in a given design style. */
function usePreview(slide: Slide | null, style: (typeof STYLES)[number]["id"] | undefined, handle: string) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!slide) return;
    let live = true;
    const c: CarouselDraft = { ...carouselDefaults, handle, style, numbers: false, swipe: false, slides: [slide], active: 0 };
    loadAssets(slidePhotos(slide, c)).then((a) => {
      const cv = canvas.current;
      if (!live || !cv) return;
      const f = FORMATS.post;
      cv.width = f.w;
      cv.height = f.h;
      const ctx = cv.getContext("2d")!;
      if (slide.kind === "cover") withStyle(style, () => renderThumbnail(ctx, f, slide.d, a));
      else renderSlide(ctx, c, 0, a);
    });
    return () => {
      live = false;
    };
  }, [slide, style, handle]);
  return canvas;
}

function Card({
  item,
  photos,
  handle,
  onSave,
  onNew,
  onNearest,
  onRetry,
  onRemove,
}: {
  item: InspirationItem;
  photos: (Photo | null)[];
  handle: string;
  onSave: () => void;
  onNew: (where: "carousel" | "thumbnail") => void;
  onNearest: (where: "carousel" | "thumbnail") => void;
  onRetry: (note: string) => Promise<void>;
  onRemove: () => void;
}) {
  const m = item.match;
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const style = STYLES.find((s) => s.id === m.style);
  const nearestLabel = isCoverMatch(m) ? `${COVER_LABEL[m.coverLayout]} cover` : TEXT_VARIANTS.find((v) => v.value === textVariantOf(m))?.label;

  // The slides are rebuilt only when the match or layout changes, so the previews don't redraw on every keystroke.
  const [nearest, custom] = useMemoSlides(item, photos);
  const nearestCanvas = usePreview(nearest, m.style, handle);
  const customCanvas = usePreview(custom, undefined, handle);

  async function retry() {
    setBusy(true);
    setErr("");
    try {
      await onRetry(note);
      setNote("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't make a new layout.");
    }
    setBusy(false);
  }

  return (
    <article className="space-y-5 rounded-sheet bg-white/70 p-5 ring-1 ring-rule">
      <div className="grid gap-5 md:grid-cols-3">
        <figure className="space-y-1">
          {/* Brand files need the session cookie, so a plain <img>. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.src} alt={`Reference: ${item.name}`} className="max-h-[440px] w-full rounded-lg object-contain ring-1 ring-rule" />
          <figcaption className="text-[0.72rem] text-stone">The design you liked</figcaption>
        </figure>
        <figure className="space-y-1">
          {item.layout ? (
            <canvas ref={customCanvas} className="aspect-[4/5] w-full rounded-lg bg-taupe/30 shadow-tile ring-2 ring-champagne" aria-label="New layout from this design, in your brand" />
          ) : (
            <div className="grid aspect-[4/5] place-items-center rounded-lg bg-taupe/20 p-6 text-center text-[0.8rem] text-stone">No new layout yet. Try again to make one.</div>
          )}
          <figcaption className="text-[0.72rem] text-stone">
            <strong className="text-ink">New layout{item.layout ? `: ${item.layout.name}` : ""}</strong> · in your brand, with sample words
            {item.layout && photoCount(item.layout) > 1 ? ` and ${photoCount(item.layout)} photos` : ""}
          </figcaption>
        </figure>
        <figure className="space-y-1">
          <canvas ref={nearestCanvas} className="aspect-[4/5] w-full rounded-lg bg-taupe/30 shadow-tile" aria-label="Nearest built-in layout, in your brand" />
          <figcaption className="text-[0.72rem] text-stone">
            Nearest built-in: {style?.label} style · {nearestLabel} · {m.background}
          </figcaption>
        </figure>
      </div>

      <div className="grid gap-5 text-[0.86rem] md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-3">
          <p>{m.description}</p>
          {m.techniques.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {m.techniques.map((t) => (
                <li key={t} className="rounded-full bg-taupe/40 px-2.5 py-1 text-[0.76rem]">
                  {t}
                </li>
              ))}
            </ul>
          )}
          {m.cannotMatch.length > 0 && (
            <p className="text-[0.8rem] text-stone">
              <span className="font-medium text-ink">Can&rsquo;t reproduce:</span> {m.cannotMatch.join("; ")}
            </p>
          )}
        </div>
        <div className="space-y-3">
          {item.layout && (
            <>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary btn-sm" onClick={() => onNew("carousel")}>
                  Use in a carousel
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => onNew("thumbnail")}>
                  Use for a thumbnail
                </button>
                <button type="button" className="btn btn-outline btn-sm" disabled={Boolean(item.layoutId)} onClick={onSave}>
                  {item.layoutId ? "Saved to your layouts" : "Save to your layouts"}
                </button>
              </div>
              <p className="text-[0.72rem] text-stone">Using it saves it too, so it shows up in the layout pickers and in Shuffle.</p>
            </>
          )}
          <div className="flex gap-2">
            <input className="field flex-1" placeholder="Not quite? Say what to change (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
            <button type="button" className="btn btn-outline btn-sm shrink-0" disabled={busy} onClick={retry}>
              {busy ? "Working…" : "Try again"}
            </button>
          </div>
          {err && <p className="text-[0.8rem] text-alert">{err}</p>}
          <p className="text-[0.78rem] text-stone">
            Or use the nearest built-in layout:{" "}
            <button type="button" className="underline underline-offset-4 hover:text-ink" onClick={() => onNearest("carousel")}>
              carousel
            </button>{" "}
            ·{" "}
            <button type="button" className="underline underline-offset-4 hover:text-ink" onClick={() => onNearest("thumbnail")}>
              thumbnail
            </button>
            <button type="button" className="float-right underline underline-offset-4 hover:text-alert" onClick={onRemove}>
              Remove
            </button>
          </p>
        </div>
      </div>
    </article>
  );
}

/** The two preview slides for an item: the nearest built-in layout, and the new one. */
function useMemoSlides(item: InspirationItem, photos: (Photo | null)[]): [Slide, Slide | null] {
  const key = `${item.id}:${JSON.stringify(item.layout ?? null)}:${photos.map((p) => p?.src).join("|")}`;
  const ref = useRef<{ key: string; slides: [Slide, Slide | null] } | null>(null);
  if (ref.current?.key !== key) {
    const nearest = slideFromMatch(item.match, photos[0]);
    const custom = item.layout ? slideFromLayout({ id: item.id, name: item.layout.name, spec: item.layout, createdAt: item.createdAt }, photos) : null;
    ref.current = { key, slides: [nearest, custom] };
  }
  return ref.current.slides;
}
