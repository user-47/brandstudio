"use client";

import { useEffect, useRef, useState } from "react";
import { Section, Segmented, TextField, Toggle } from "@/components/studio/controls";
import Link from "next/link";
import { EndEditor, FontPicker, GiveawayEditor, PhotoSlideEditor, QuestionEditor, StyleChoice, THEMES, TextEditor, ThumbnailEditor, nudge } from "@/components/studio/editors";
import type { StyleId } from "@/lib/brand/styles";
import { dealLayouts } from "@/lib/studio/layouts";
import { useBrandLayouts } from "@/components/studio/useBrandLayouts";
import { useBrand } from "@/components/studio/BrandContext";
import { brandPath } from "@/lib/studio/scope";
import { exportBlockers } from "@/lib/studio/preflight";
import { ToolLayout, Workspace, download, renderToBlob, slug, useDraft } from "@/components/studio/Workspace";
import { loadAssets, type Theme } from "@/lib/studio/draw";
import { FORMATS } from "@/lib/studio/formats";
import {
  MAX_SLIDES,
  PRESETS,
  SLIDE_KINDS,
  carouselDefaults,
  changeKind,
  hasCardBackground,
  makeSlide,
  newId,
  numberRange,
  renderSlide,
  slidePhotos,
  slideNumber,
  slideTheme,
  slideVideos,
  type CarouselDraft,
  type Slide,
  type SlideKind,
} from "@/lib/studio/templates/carousel";
import { renderVideo } from "@/lib/studio/video";
import { createZip } from "@/lib/studio/zip";
import { currentScope } from "@/lib/studio/scope";

const KIND_LABEL = Object.fromEntries(SLIDE_KINDS.map((k) => [k.kind, k.label])) as Record<SlideKind, string>;

export function CarouselStudio() {
  const { draft: c, update, reset } = useDraft<CarouselDraft>("carousel", carouselDefaults);
  const brandLayouts = useBrandLayouts();
  const i = Math.min(Math.max(0, c.active), c.slides.length - 1);
  const s = c.slides[i];
  const [tab, setTab] = useState<"slide" | "carousel">("slide");

  /** Patch the active slide's settings. */
  const patch = (p: object) => update((cur) => ({ slides: cur.slides.map((x, j) => (j === i ? ({ ...x, d: { ...x.d, ...p } } as Slide) : x)) }));
  /** "default" follows the carousel; anything else is the slide's own background. */
  const setBackground = (v: Theme | "default") =>
    update((cur) => ({
      slides: cur.slides.map((x, j) => (j !== i ? x : v === "default" ? { ...x, ownTheme: false } : ({ ...x, ownTheme: true, d: { ...x.d, theme: v } } as Slide))),
    }));
  const move = (dir: -1 | 1) =>
    update((cur) => {
      const j = i + dir;
      if (j < 0 || j >= cur.slides.length) return {};
      const slides = [...cur.slides];
      [slides[i], slides[j]] = [slides[j], slides[i]];
      return { slides, active: j };
    });
  const insert = (slide: Slide) => update((cur) => ({ slides: [...cur.slides.slice(0, i + 1), slide, ...cur.slides.slice(i + 1)], active: i + 1 }));
  const remove = () => update((cur) => (cur.slides.length <= 1 ? {} : { slides: cur.slides.filter((_, j) => j !== i), active: Math.max(0, i - 1) }));

  const setKind = (kind: SlideKind) => update((cur) => ({ slides: cur.slides.map((x, j) => (j === i ? changeKind(x, kind) : x)) }));
  const range = numberRange(c);
  const customNumbers = range.first !== 0 || range.last !== c.slides.length - 1;
  /** Start or end the numbering at the active slide (the first/last slide clears it back to the default). */
  const numberHere = (edge: "start" | "end") =>
    update((cur) => {
      const r = numberRange(cur);
      const id = cur.slides[i]?.id;
      if (edge === "start") return { numberStart: i === 0 ? undefined : id, numberEnd: r.last < i ? undefined : cur.numberEnd };
      return { numberEnd: i === cur.slides.length - 1 ? undefined : id, numberStart: r.first > i ? undefined : cur.numberStart };
    });

  const draggable = s && (s.kind === "cover" || s.kind === "photo" || slideTheme(s, c) === "photo");

  return (
    <ToolLayout
      title="Carousels"
      intro="Build a whole Instagram carousel: same look on every slide, numbered automatically. Download all the slides at once."
      onReset={reset}
      controlsTop={
        <div role="tablist" aria-label="Settings" className="flex gap-1 rounded-full bg-white/90 p-1 shadow-soft ring-1 ring-white backdrop-blur-md">
          {(
            [
              ["slide", s ? `Slide ${i + 1} · ${KIND_LABEL[s.kind]}` : "This slide"],
              ["carousel", "Carousel"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-selected={tab === id}
              aria-controls="carousel-settings"
              onClick={() => setTab(id)}
              className={`flex-1 whitespace-nowrap rounded-full px-3 py-2 text-[0.8rem] font-medium transition-all ${tab === id ? "bg-ink text-linen shadow" : "text-ink/70 hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
      }
      controls={
        <div id="carousel-settings" role="tabpanel" aria-labelledby={`tab-${tab}`} className="space-y-4">
          {tab === "carousel" && (
            <Section title="Look and layouts">
              <StyleChoice value={c.style} onChange={(style) => update({ style })} note="Just for this carousel. The brand kit sets the default." />
              <div className="space-y-1.5">
                <button type="button" className="btn btn-outline btn-sm w-full" onClick={() => update((cur) => ({ slides: dealLayouts(cur.slides, Math.random, brandLayouts) }))}>
                  Shuffle layouts
                </button>
                <p className="text-[0.72rem] text-stone">Gives the cover and every text slide a layout that fits its words, never the same one twice in a row. The words stay. Press again for another mix.</p>
              </div>
              <p className="text-[0.72rem] text-stone">
                Seen a design you like?{" "}
                <Link href={brandPath("/inspiration")} className="underline underline-offset-4 hover:text-ink">
                  Match a design
                </Link>{" "}
                to build one like it in this brand.
              </p>
            </Section>
          )}
          {tab === "carousel" && (
            <Section title="Carousel">
              <TextField label="Name" value={c.name} onChange={(name) => update({ name })} hint="used in file names" max={40} />
              <Segmented
                label="Size"
                value={c.format}
                onChange={(format) => update({ format })}
                options={[
                  { value: "post", label: "Portrait 4:5" },
                  { value: "square", label: "Square 1:1" },
                ]}
              />
              <Segmented label="Default background" value={c.theme} onChange={(theme) => update({ theme })} options={THEMES} />
              <p className="-mt-2 text-[0.72rem] text-stone">For card slides. Any slide can pick its own background instead.</p>
              <FontPicker label="Typeface (all slides)" value={c.font} onChange={(font) => update({ font })} />
              <p className="-mt-2 text-[0.72rem] text-stone">Any slide can pick its own in its Text style settings (This slide tab).</p>
              <Toggle label="Slide numbers" hint="“2 / 6” at the bottom of each slide" checked={c.numbers} onChange={(numbers) => update({ numbers })} />
              {c.numbers && c.slides.length > 1 && (
                <p className="-mt-2 text-[0.72rem] text-stone">
                  {customNumbers ? `Numbered from slide ${range.first + 1} to slide ${range.last + 1}.` : "Every slide is numbered."} To change where the numbers start or end, pick a slide and use Slide numbers in its settings.
                  {customNumbers && (
                    <>
                      {" "}
                      <button type="button" className="underline underline-offset-4 hover:text-ink" onClick={() => update({ numberStart: undefined, numberEnd: undefined })}>
                        Number every slide
                      </button>
                    </>
                  )}
                </p>
              )}
              <Toggle label="“Swipe” hint on the first slide" checked={c.swipe} onChange={(swipe) => update({ swipe })} />
              <TextField label="Handle on question slides" value={c.handle} onChange={(handle) => update({ handle })} />
              <div className="space-y-1.5">
                <p className="text-[0.8rem] font-medium text-ink/80">Start from a template</p>
                <div className="flex flex-wrap gap-2">
                  {PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="rounded-full px-3 py-1.5 text-[0.78rem] font-medium ring-1 ring-ink/25 hover:bg-white"
                      onClick={() => {
                        if (window.confirm(`Replace the current slides with the “${p.label}” template?`)) update({ ...p.build(), active: 0 });
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </Section>
          )}

          {tab === "slide" && s && (
            <>
              <Section title="Slide type">
                <div className="grid grid-cols-3 gap-2" role="group" aria-label="Slide type">
                  {SLIDE_KINDS.map((k) => (
                    <button
                      key={k.kind}
                      type="button"
                      aria-pressed={s.kind === k.kind}
                      title={k.hint}
                      onClick={() => setKind(k.kind)}
                      className={`rounded-xl px-2 py-2 text-[0.8rem] font-medium transition-all ${s.kind === k.kind ? "bg-ink text-linen shadow" : "bg-white/70 ring-1 ring-ink/15 hover:ring-champagne"}`}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
                <p className="text-[0.72rem] text-stone">Words, photo and typeface carry over. Switch back any time to get this slide exactly as it was.</p>
              </Section>
              {c.numbers && c.slides.length > 1 && (
                <Section title="Slide numbers">
                  <p className="text-[0.8rem] text-ink/85">
                    {c.swipe && i === 0 ? "This slide shows “Swipe” instead of a number." : slideNumber(c, i) ? `This slide shows “${slideNumber(c, i)}”.` : "This slide has no number."}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="btn btn-outline btn-sm" disabled={range.first === i} onClick={() => numberHere("start")}>
                      Start numbering here
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" disabled={range.last === i} onClick={() => numberHere("end")}>
                      End numbering here
                    </button>
                  </div>
                  {customNumbers && (
                    <button type="button" className="text-[0.78rem] text-stone underline underline-offset-4 hover:text-ink" onClick={() => update({ numberStart: undefined, numberEnd: undefined })}>
                      Number every slide
                    </button>
                  )}
                </Section>
              )}
              {hasCardBackground(s) && !(s.kind === "text" && s.d.variant === "custom") && (
                <Section title="Background">
                  <Segmented
                    label="This slide's background"
                    value={s.ownTheme ? s.d.theme : "default"}
                    onChange={setBackground}
                    options={[
                      { value: "default", label: "Default" },
                      { value: "dark", label: "Dark" },
                      { value: "light", label: "Light" },
                      { value: "photo", label: "Photo / video" },
                    ]}
                  />
                  <p className="text-[0.72rem] text-stone">
                    {s.ownTheme ? "Only this slide. Changing the default won’t affect it." : `Follows the default (${THEMES.find((t) => t.value === c.theme)?.label}).`}
                  </p>
                </Section>
              )}
              <SlideEditor key={`${s.id}-${s.kind}`} slide={s} theme={slideTheme(s, c)} patch={patch} designStyle={c.style} />
            </>
          )}
        </div>
      }
      workspace={
        <div className="space-y-5">
          <SlideStrip
            c={c}
            active={i}
            onSelect={(active) => {
              update({ active });
              setTab("slide");
            }}
            onMove={move}
            onInsert={(slide) => {
              insert(slide);
              setTab("slide");
            }}
            onRemove={remove}
          />
          {s && (
            <Workspace
              tool="carousel"
              name={`${c.name}-${String(i + 1).padStart(2, "0")}`}
              formats={[c.format]}
              render={(ctx, _f, a) => renderSlide(ctx, c, i, a)}
              photos={slidePhotos(s, c)}
              videos={slideVideos(s, c)}
              onDrag={draggable ? (dx, dy) => update((cur) => ({ slides: cur.slides.map((x, j) => (j === i && "photo" in x.d ? ({ ...x, d: { ...x.d, photo: nudge(x.d.photo, dx, dy) } } as Slide) : x)) })) : undefined}
              deps={c}
              caption={
                <p className="text-center text-[0.8rem] text-stone">
                  Slide {i + 1} of {c.slides.length} · {FORMATS[c.format].label} {FORMATS[c.format].w}×{FORMATS[c.format].h}
                </p>
              }
              actions={<ExportAll c={c} />}
              singleLabel="This slide"
              reserve="25rem"
            />
          )}
        </div>
      }
    />
  );
}

function SlideEditor({ slide: s, theme, patch, designStyle }: { slide: Slide; theme: Theme; patch: (p: object) => void; designStyle?: StyleId }) {
  const own = Boolean(s.ownTheme);
  switch (s.kind) {
    case "cover":
      return <ThumbnailEditor d={s.d} update={patch} inCarousel designStyle={designStyle} />;
    case "text":
      return <TextEditor d={s.d} update={patch} theme={theme} ownBackground={own} designStyle={designStyle} />;
    case "photo":
      return <PhotoSlideEditor d={s.d} update={patch} />;
    case "question":
      return <QuestionEditor d={s.d} update={patch} theme={theme} inCarousel />;
    case "giveaway":
      return <GiveawayEditor d={s.d} update={patch} theme={theme} ownBackground={own} />;
    case "end":
      return <EndEditor d={s.d} update={patch} theme={theme} ownBackground={own} />;
  }
}

/** Thumbnails of every slide, with reorder / duplicate / delete / add. */
function SlideStrip({
  c,
  active,
  onSelect,
  onMove,
  onInsert,
  onRemove,
}: {
  c: CarouselDraft;
  active: number;
  onSelect: (i: number) => void;
  onMove: (dir: -1 | 1) => void;
  onInsert: (s: Slide) => void;
  onRemove: () => void;
}) {
  const refs = useRef<(HTMLCanvasElement | null)[]>([]);
  const f = FORMATS[c.format];
  const thumbW = 84;

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      const a = await loadAssets(c.slides.flatMap((s) => slidePhotos(s, c))).catch(() => null);
      if (!a || cancelled) return;
      const off = document.createElement("canvas");
      off.width = f.w;
      off.height = f.h;
      const ctx = off.getContext("2d")!;
      const dpr = window.devicePixelRatio || 1;
      for (let j = 0; j < c.slides.length; j++) {
        if (cancelled) return;
        ctx.clearRect(0, 0, f.w, f.h);
        renderSlide(ctx, c, j, a);
        const tc = refs.current[j];
        if (!tc) continue;
        tc.width = Math.round(thumbW * dpr);
        tc.height = Math.round((thumbW * dpr * f.h) / f.w);
        const tctx = tc.getContext("2d")!;
        tctx.imageSmoothingQuality = "high";
        tctx.drawImage(off, 0, 0, tc.width, tc.height);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [c, f.w, f.h]);

  const s = c.slides[active];
  const btn = "rounded-full px-3 py-1.5 text-[0.75rem] font-medium ring-1 ring-ink/20 hover:bg-white disabled:opacity-35";

  return (
    <div className="rounded-2xl bg-white/60 p-4 ring-1 ring-white">
      {/* Wraps onto more rows rather than scrolling, so every slide stays visible (up to 20). */}
      <ol className="flex flex-wrap gap-3" aria-label="Slides">
        {c.slides.map((slide, j) => (
          <li key={slide.id} className="shrink-0">
            <button
              type="button"
              onClick={() => onSelect(j)}
              aria-current={j === active ? "true" : undefined}
              aria-label={`Slide ${j + 1}, ${KIND_LABEL[slide.kind]}`}
              className={`block overflow-hidden rounded-lg transition-all ${j === active ? "ring-[3px] ring-champagne ring-offset-2 ring-offset-linen" : "opacity-80 ring-1 ring-black/10 hover:opacity-100"}`}
            >
              <canvas ref={(el) => void (refs.current[j] = el)} style={{ width: thumbW, aspectRatio: `${f.w} / ${f.h}` }} className="block bg-taupe/50" />
            </button>
            <p className="mt-1.5 text-center text-[0.68rem] text-stone">
              {j + 1} · {KIND_LABEL[slide.kind]}
            </p>
          </li>
        ))}
        {c.slides.length < MAX_SLIDES && (
          <li className="shrink-0">
            <button
              type="button"
              onClick={() => onInsert(makeSlide("text"))}
              title="Adds a text slide; change its type in the settings"
              style={{ width: thumbW, aspectRatio: `${f.w} / ${f.h}` }}
              className="grid place-items-center rounded-lg border-2 border-dashed border-ink/20 text-2xl text-ink/70 hover:border-champagne hover:text-ink"
              aria-label="Add a slide"
            >
              +
            </button>
          </li>
        )}
      </ol>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className={btn} disabled={active === 0} onClick={() => onMove(-1)}>
          ← Move
        </button>
        <button type="button" className={btn} disabled={active === c.slides.length - 1} onClick={() => onMove(1)}>
          Move →
        </button>
        <button type="button" className={btn} disabled={!s || c.slides.length >= MAX_SLIDES} onClick={() => s && onInsert({ ...structuredClone(s), id: newId() })}>
          Duplicate
        </button>
        <button type="button" className={`${btn} text-alert`} disabled={c.slides.length <= 1} onClick={onRemove}>
          Delete
        </button>
        <span className="ml-auto text-[0.72rem] text-stone">
          {c.slides.length} / {MAX_SLIDES} slides
        </span>
      </div>
    </div>
  );
}

/** Download every slide as a ZIP. */
function ExportAll({ c }: { c: CarouselDraft }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const { brand } = useBrand();
  const blockers = exportBlockers(brand.status, [], brand.claimsToReview);
  const blocked = blockers.length > 0;
  const videos = c.slides.filter((s) => slideVideos(s, c).length > 0).length;

  /** Photo slides become PNGs and video slides MP4s, numbered in carousel order. */
  async function renderAll(): Promise<File[]> {
    const f = FORMATS[c.format];
    const base = `${currentScope().id}-${slug(c.name)}`;
    const files: File[] = [];
    const notes = new Set<string>();
    let done = 0;
    try {
      for (let j = 0; j < c.slides.length; j++) {
        const name = `${base}-${String(j + 1).padStart(2, "0")}`;
        const draw = (ctx: CanvasRenderingContext2D, _f: unknown, a: Parameters<typeof renderSlide>[3]) => renderSlide(ctx, c, j, a);
        const clips = slideVideos(c.slides[j], c);
        if (clips.length) {
          let warnings: string[] = [];
          await renderToBlob(f, draw, slidePhotos(c.slides[j], c), (w) => {
            warnings = w;
          });
          if (warnings.length) throw new Error(`Slide ${j + 1}: ${warnings.join(" ")}`);
          done++;
          const label = videos > 1 ? `Making video ${done} of ${videos}` : "Making the video";
          setStatus(`${label}…`);
          const { blob, notes: n } = await renderVideo(f, draw, slidePhotos(c.slides[j], c), clips, (p) => setStatus(`${label}… ${Math.round(p * 100)}%`));
          n.forEach((x) => notes.add(x));
          files.push(new File([blob], `${name}.mp4`, { type: "video/mp4" }));
        } else {
          let warnings: string[] = [];
          const blob = await renderToBlob(f, draw, slidePhotos(c.slides[j], c), (w) => {
            warnings = w;
          });
          if (warnings.length) throw new Error(`Slide ${j + 1}: ${warnings.join(" ")}`);
          files.push(new File([blob], `${name}.png`, { type: "image/png" }));
        }
      }
    } finally {
      setStatus([...notes].join(" "));
    }
    return files;
  }

  async function zip() {
    setBusy(true);
    setError("");
    try {
      const files = await renderAll();
      const entries = await Promise.all(files.map(async (file) => ({ name: file.name, data: new Uint8Array(await file.arrayBuffer()) })));
      download(createZip(entries), `${currentScope().id}-${slug(c.name)}-carousel.zip`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="btn btn-gloss btn-sm"
        disabled={busy || blocked}
        title={blocked ? blockers.join(" ") : undefined}
        onClick={zip}
      >
        {busy ? "Preparing…" : `Download all ${c.slides.length} (.zip)`}
      </button>
      {blocked && (
        <span className="w-full text-[0.75rem] text-alert">
          {blockers.join(" ")} <a className="underline" href={`/b/${brand.id}/kit`}>Review the kit</a>
        </span>
      )}
      {(status || (videos > 0 && !busy)) && (
        <span className="w-full text-[0.75rem] text-stone" aria-live="polite">
          {status || `${videos} video slide${videos > 1 ? "s" : ""} download${videos > 1 ? "" : "s"} as MP4. Making ${videos > 1 ? "them" : "it"} takes a little while.`}
        </span>
      )}
      {error && <span className="w-full text-[0.75rem] text-alert">{error}</span>}
    </>
  );
}
