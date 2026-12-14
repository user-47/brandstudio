"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { checkContrast, loadAssets, mediaKey, type Assets, type ContrastIssue, type Photo } from "@/lib/studio/draw";
import { useStudioMenu } from "@/components/studio/StudioShell";
import { useBrand } from "@/components/studio/BrandContext";
import { renderVideo } from "@/lib/studio/video";
import { brandify, currentScope, studioKey } from "@/lib/studio/scope";
import { exportBlockers } from "@/lib/studio/preflight";

/** Turns measured contrast problems into one or two plain-language warnings. */
export function contrastWarnings(issues: ContrastIssue[]): string[] {
  return issues
    .sort((a, b) => a.ratio - b.ratio)
    .slice(0, 2)
    .map((i) => `Hard to read: “${i.text}” is ${i.ratio}:1 against what's behind it (needs ${i.need}:1). Add shade, darken or move the photo, or switch background.`);
}
import {
  FEED_SIZE,
  FORMATS,
  SAFE_ZONES,
  type Format,
  type FormatId,
} from "@/lib/studio/formats";

export type Render = (
  ctx: CanvasRenderingContext2D,
  f: Format,
  a: Assets,
) => string[];

/**
 * Keeps a tool's settings in this browser between visits, per brand (photos you uploaded aren't
 * kept — only library photos are). `?photo=/api/brands/…` in the URL pre-selects a photo.
 */
export function useDraft<T extends object>(
  key: string,
  defaults: T,
  withPhoto?: (d: T, src: string) => T,
) {
  const [draft, setDraft] = useState<T>(defaults);
  const loaded = useRef(false);

  useEffect(() => {
    let next = brandify(defaults);
    try {
      const saved = localStorage.getItem(studioKey(key));
      if (saved)
        next = {
          ...defaults,
          ...JSON.parse(saved, (_k, v) =>
            v &&
            typeof v === "object" &&
            typeof v.src === "string" &&
            v.src.startsWith("blob:")
              ? null
              : v,
          ),
        };
    } catch {}
    const photo = new URLSearchParams(window.location.search).get("photo");
    if (photo && photo.startsWith(`/api/brands/${currentScope().id}/`) && withPhoto)
      next = withPhoto(next, photo);
    setDraft(next);
    loaded.current = true;
    // Load once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(studioKey(key), JSON.stringify(draft));
      } catch {}
    }, 300);
    return () => clearTimeout(t);
  }, [key, draft]);

  const update = useCallback(
    (patch: Partial<T> | ((d: T) => Partial<T>)) =>
      setDraft((d) => ({
        ...d,
        ...(typeof patch === "function" ? patch(d) : patch),
      })),
    [],
  );
  const reset = useCallback(() => setDraft(defaults), [defaults]);
  return { draft, update, reset };
}

export async function renderToBlob(
  f: Format,
  render: Render,
  photos: (string | null | undefined)[],
  onWarnings?: (warnings: string[]) => void,
) {
  const a = await loadAssets(photos);
  const c = document.createElement("canvas");
  c.width = f.w;
  c.height = f.h;
  const { result, issues } = checkContrast(() => render(c.getContext("2d")!, f, a));
  onWarnings?.([...result, ...contrastWarnings(issues)]);
  return new Promise<Blob>((resolve, reject) =>
    c.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Export failed"))),
      "image/png",
    ),
  );
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "design";

/**
 * Where ToolLayout wants the export panel (the bottom of the settings side). `undefined` outside
 * ToolLayout (the panel stays under the preview); `null` until the spot has mounted.
 */
const ExportSlot = createContext<HTMLElement | null | undefined>(undefined);

/** Preview shared by every tool; its export panel goes to the settings side (see ExportSlot). */
export function Workspace({
  tool,
  name,
  formats,
  render,
  photos,
  onDrag,
  deps,
  actions,
  caption,
  singleLabel = "Download PNG",
  reserve = "15rem",
  videos = [],
}: {
  tool: string;
  /** Used in exported file names. */
  name: string;
  formats: FormatId[];
  render: Render;
  photos: (string | null | undefined)[];
  /** Drag on the preview to move the main photo (fractions of the preview size). */
  onDrag?: (dx: number, dy: number) => void;
  deps: unknown;
  /** Extra buttons next to Download (e.g. "Add to carousel", "Download all"). */
  actions?: React.ReactNode;
  /** Shown above the preview instead of format tabs when there's only one format. */
  caption?: React.ReactNode;
  /** Label for the single download; when changed, that button steps back so `actions` can lead. */
  singleLabel?: string;
  /** Vertical space taken by other UI, so tall previews still fit the screen. */
  reserve?: string;
  /** The design's videos, main one first: the preview can play them, and the download is an MP4. */
  videos?: Photo[];
}) {
  const [chosen, setFormatId] = useState<FormatId>(formats[0]);
  // Follows the parent if the allowed formats change (e.g. a carousel switches to square).
  const formatId = formats.includes(chosen) ? chosen : formats[0];
  const [warnings, setWarnings] = useState<string[]>([]);
  const [safe, setSafe] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const { brand } = useBrand();
  const blockers = exportBlockers(brand.status, warnings, brand.claimsToReview);
  const blocked = blockers.length > 0;
  const video = videos[0] ?? null;
  const isPlaying = playing && Boolean(video);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // The playback loop reads the latest render, so edits show while the video plays.
  const renderRef = useRef(render);
  renderRef.current = render;
  const tinyRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const f = FORMATS[formatId];
  const feed = FEED_SIZE[formatId];
  const slot = useContext(ExportSlot);

  useEffect(() => {
    let cancelled = false;
    loadAssets(photos)
      .then((a) => {
        const c = canvasRef.current;
        if (cancelled || !c) return;
        const ctx = c.getContext("2d")!;
        ctx.clearRect(0, 0, f.w, f.h);
        const { result, issues } = checkContrast(() => render(ctx, f, a));
        setWarnings([...result, ...contrastWarnings(issues)]);
        const t = tinyRef.current;
        if (t) {
          const dpr = window.devicePixelRatio || 1;
          t.width = Math.round(feed.w * dpr);
          t.height = Math.round((feed.w * f.h * dpr) / f.w);
          const tctx = t.getContext("2d")!;
          tctx.imageSmoothingQuality = "high";
          tctx.drawImage(c, 0, 0, t.width, t.height);
        }
        setError("");
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
    // `deps` carries the draft; render/photos are derived from it. `slot`: the export panel
    // (with the actual-size canvas) mounts once its spot exists.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deps, formatId, slot]);

  // Play the videos in the preview, drawing the design over every frame. Each loops within its
  // own trim; the main one sets the pace and is the only one with sound.
  const clips = isPlaying ? videos : [];
  const clipsKey = clips.map((c) => `${mediaKey(c)}|${c.video?.length}|${c.video?.sound}`).join(",");
  useEffect(() => {
    if (!clips.length) return;
    let stopped = false;
    const players = clips.map((c, i) => {
      const el = document.createElement("video");
      el.playsInline = true;
      el.muted = i > 0 || !c.video?.sound;
      el.src = c.src;
      return { el, key: mediaKey(c), start: c.video?.start ?? 0, length: c.video?.length ?? 1 };
    });
    const main = players[0].el;
    let assets: Assets | null = null;
    const draw = () => {
      if (stopped) return;
      for (const p of players) if (p.el.currentTime >= p.start + p.length || p.el.ended) p.el.currentTime = p.start;
      const c = canvasRef.current;
      if (assets && c && main.readyState >= 2) {
        const ctx = c.getContext("2d")!;
        ctx.clearRect(0, 0, f.w, f.h);
        const images = new Map(assets.images);
        for (const p of players) if (p.el.readyState >= 2) images.set(p.key, p.el);
        renderRef.current(ctx, f, { ...assets, images });
      }
      if ("requestVideoFrameCallback" in main) main.requestVideoFrameCallback(draw);
      else requestAnimationFrame(draw);
    };
    loadAssets(photos)
      .then(async (a) => {
        assets = a;
        await Promise.all(
          players.map(async (p) => {
            p.el.currentTime = p.start;
            await p.el.play().catch(async () => {
              p.el.muted = true; // the browser blocked sound; play silently
              await p.el.play();
            });
          }),
        );
        draw();
      })
      .catch((e: Error) => {
        if (!stopped) {
          setError(e.message);
          setPlaying(false);
        }
      });
    return () => {
      stopped = true;
      for (const p of players) {
        p.el.pause();
        p.el.removeAttribute("src");
        p.el.load();
      }
    };
    // Restart when the clips or format change; edits to the text come through renderRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipsKey, formatId]);

  /** Renders a format and refuses to hand back a blob when its own preflight fails. */
  async function renderChecked(fmt: Format): Promise<Blob> {
    return renderToBlob(fmt, render, photos, (warnings) => {
      if (warnings.length) throw new Error(`${fmt.label}: ${warnings.join(" ")}`);
    });
  }

  /** MP4s for each format asked for (one, or "All sizes"). */
  async function exportVideo(ids: FormatId[]) {
    if (!videos.length) return;
    setBusy(true);
    setNote("");
    setError("");
    setProgress(0);
    try {
      // Check every requested format before downloading anything.
      for (const id of ids) await renderChecked(FORMATS[id]);
      const notes = new Set<string>();
      for (const id of ids) {
        const fmt = FORMATS[id];
        const r = await renderVideo(fmt, render, photos, videos, setProgress);
        download(r.blob, `${currentScope().id}-${tool}-${slug(name)}-${id}-${fmt.w}x${fmt.h}.mp4`);
        r.notes.forEach((n) => notes.add(n));
      }
      setNote([...notes].join(" "));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  async function exportFormats(ids: FormatId[]) {
    if (videos.length) return exportVideo(ids);
    setBusy(true);
    setError("");
    try {
      // Render and preflight every format first, so a failure never leaves a partial export.
      const rendered: { id: FormatId; blob: Blob }[] = [];
      for (const id of ids) rendered.push({ id, blob: await renderChecked(FORMATS[id]) });
      for (const { id, blob } of rendered) {
        const fmt = FORMATS[id];
        download(blob, `${currentScope().id}-${tool}-${slug(name)}-${id}-${fmt.w}x${fmt.h}.png`);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const exportPanel = (
    <section aria-label="Export" className="space-y-4 rounded-2xl border border-white/80 bg-white/60 p-5 shadow-card">
      <p aria-hidden className="eyebrow text-[0.62rem] text-bronze">
        Export
      </p>
      <div className="flex items-start gap-4">
        <div className="flex shrink-0 flex-col items-center gap-1.5">
          <canvas ref={tinyRef} style={{ width: feed.w }} className="rounded-md shadow ring-1 ring-black/5" aria-hidden />
          <span className="text-center text-[0.66rem] text-stone">Actual size · {feed.label}</span>
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          {brand.status !== "approved" && (
            <p className="text-[0.8rem] text-alert">
              This kit is still a draft. <a className="underline" href={`/b/${brand.id}/kit`}>Review and approve it</a> before exporting.
            </p>
          )}
          {brand.claimsToReview > 0 && (
            <p className="text-[0.8rem] text-alert">
              {brand.claimsToReview} claim{brand.claimsToReview === 1 ? " needs" : "s need"} review before exporting. <a className="underline" href={`/b/${brand.id}/kit`}>Review claims</a>
            </p>
          )}
          {warnings.length > 0 ? (
            <ul className="space-y-1.5" aria-live="polite">
              {warnings.map((w) => (
                <li key={w} className="flex gap-2 text-[0.8rem] text-ink/85">
                  <span
                    aria-hidden
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-champagne"
                  />
                  {w}
                </li>
              ))}
            </ul>
          ) : blockers.length === 0 ? (
            <p className="text-[0.8rem] text-ok">
              Looks good. Ready to export.
            </p>
          ) : null}
          {error && <p className="text-[0.8rem] text-alert">{error}</p>}
          {note && <p className="text-[0.8rem] text-ink/85">{note}</p>}
          {progress !== null && (
            <div className="space-y-1" aria-live="polite">
              <div className="h-1.5 overflow-hidden rounded-full bg-taupe/60">
                <div className="h-full rounded-full bg-champagne-lo transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
              <p className="text-[0.72rem] text-stone">Making the video… {Math.round(progress * 100)}%. Keep this tab open.</p>
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={`btn btn-sm ${singleLabel === "Download PNG" ? "btn-gloss" : "btn-outline"}`}
          disabled={busy || blocked}
          title={blocked ? blockers.join(" ") : undefined}
          onClick={() => exportFormats([formatId])}
        >
          {busy ? "Exporting…" : video ? `${singleLabel === "Download PNG" ? "Download" : singleLabel} (MP4)` : singleLabel}
        </button>
        {actions}
        {formats.length > 1 && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={busy || blocked}
            title={blocked ? blockers.join(" ") : undefined}
            onClick={() => exportFormats(formats)}
          >
            All {formats.length} sizes
          </button>
        )}
      </div>
    </section>
  );

  return (
    <div className="space-y-4">
      {formats.length === 1 ? (
        caption
      ) : (
        <div
          className="flex flex-wrap items-center gap-1 rounded-full bg-white/70 p-1 ring-1 ring-white"
          role="tablist"
          aria-label="Format"
        >
          {formats.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={formatId === id}
              onClick={() => setFormatId(id)}
              className={`flex-1 whitespace-nowrap rounded-full px-3 py-2 text-[0.78rem] font-medium transition-all ${formatId === id ? "bg-ink text-linen shadow" : "text-ink/70 hover:text-ink"}`}
            >
              {FORMATS[id].label}
              <span className="ml-1.5 hidden text-[0.68rem] opacity-60 xl:inline">
                {FORMATS[id].w}×{FORMATS[id].h}
              </span>
            </button>
          ))}
        </div>
      )}

      <div
        className="mx-auto"
        style={{
          // Fits the screen height too, so the whole design stays in view.
          maxWidth: `min(100%, calc((100svh - ${reserve}) * ${f.w / f.h}))`,
        }}
      >
        <div
          className={`relative overflow-hidden rounded-2xl shadow-soft ring-1 ring-black/5 ${onDrag ? "cursor-grab touch-none active:cursor-grabbing" : ""}`}
          onPointerDown={(e) => {
            if (!onDrag) return;
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerMove={(e) => {
            if (!drag.current || !onDrag) return;
            const r = e.currentTarget.getBoundingClientRect();
            onDrag(
              (e.clientX - drag.current.x) / r.width,
              (e.clientY - drag.current.y) / r.height,
            );
            drag.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          <canvas
            ref={canvasRef}
            width={f.w}
            height={f.h}
            className="block h-auto w-full"
            aria-label={`Preview, ${f.label} ${f.w} by ${f.h}`}
            role="img"
          />
          {safe &&
            SAFE_ZONES[formatId]?.map((z) => (
              <div
                key={z.label}
                aria-hidden
                className="pointer-events-none absolute flex items-center justify-center border border-dashed border-white/80 bg-espresso/55 text-[0.62rem] font-medium uppercase tracking-wider text-white"
                style={{
                  left: `${z.x * 100}%`,
                  top: `${z.y * 100}%`,
                  width: `${z.w * 100}%`,
                  height: `${z.h * 100}%`,
                }}
              >
                {z.label}
              </div>
            ))}
        </div>
      </div>
      {(onDrag || video || SAFE_ZONES[formatId]) && (
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[0.72rem] text-stone">
          {video && (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setPlaying((p) => !p)} aria-pressed={isPlaying}>
              {isPlaying ? "Pause video" : "Play video"}
            </button>
          )}
          {onDrag && <span>Drag the preview to reposition the {video ? "video" : "photo"}.</span>}
          {SAFE_ZONES[formatId] && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={safe} onChange={(e) => setSafe(e.target.checked)} className="accent-champagne-lo" />
              Show app overlays
            </label>
          )}
        </div>
      )}
      {slot === undefined ? exportPanel : slot ? createPortal(exportPanel, slot) : null}
    </div>
  );
}

/**
 * Editor layout, like a design app: the canvas on the left, the settings panel on the right.
 * On desktop both stay in view and the settings scroll on their own; on narrow screens the
 * preview sits above the settings. With the studio menu collapsed it goes two-column sooner.
 */
export function ToolLayout({
  title,
  intro,
  controls,
  controlsTop,
  workspace,
  onReset,
}: {
  title: string;
  intro: string;
  controls: React.ReactNode;
  /** Pinned to the top of the settings panel while it scrolls (e.g. tabs). */
  controlsTop?: React.ReactNode;
  workspace: React.ReactNode;
  onReset: () => void;
}) {
  const { collapsed } = useStudioMenu();
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  // Full class strings so Tailwind can see them.
  const grid = collapsed ? "lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]" : "xl:grid-cols-[minmax(0,1fr)_400px]";
  const pinned = collapsed ? "lg:sticky lg:top-6 lg:self-start" : "xl:sticky xl:top-6 xl:self-start";
  const scroller = collapsed
    ? "lg:-mx-2 lg:max-h-[calc(100svh-3rem)] lg:overflow-y-auto lg:overscroll-contain lg:px-2 lg:pb-6"
    : "xl:-mx-2 xl:max-h-[calc(100svh-3rem)] xl:overflow-y-auto xl:overscroll-contain xl:px-2 xl:pb-6";
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="display text-2xl md:text-[1.75rem]">{title}</h1>
          <p className="max-w-2xl text-[0.82rem] text-ink/70">{intro}</p>
        </div>
        <button type="button" onClick={onReset} className="text-[0.8rem] text-stone underline underline-offset-4 hover:text-ink">
          Start over
        </button>
      </div>
      <ExportSlot.Provider value={slot}>
        <div className={`mt-5 grid gap-6 ${grid}`}>
          <div className={`min-w-0 ${pinned}`}>{workspace}</div>
          <aside aria-label="Settings" className={`min-w-0 [scrollbar-width:thin] ${pinned} ${scroller}`}>
            {controlsTop && <div className="sticky top-0 z-10 mb-4 pt-0.5">{controlsTop}</div>}
            <div className="space-y-4">{controls}</div>
            <div ref={setSlot} className="mt-4 empty:hidden" />
          </aside>
        </div>
      </ExportSlot.Provider>
    </div>
  );
}
