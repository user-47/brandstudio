import { brandify, studioKey } from "../scope";
import { mediaKey, onLight, type Assets, type Photo, type Theme } from "../draw";
import { DEFAULT_FONT, type FontId } from "../fonts";
import { FORMATS, type Format } from "../formats";
import { giveawayDefaults, renderGiveaway, type GiveawayDraft } from "./giveaway";
import { questionDefaults, renderQuestion, type QuestionDraft } from "./question";
import { endDefaults, photoDefaults, renderEnd, renderPhoto, renderText, textDefaults, type EndDraft, type PhotoDraft, type TextDraft } from "./slides";
import { renderThumbnail, thumbnailDefaults, type ThumbnailDraft } from "./thumbnail";
import { pager, toneAt, withStyle } from "../style";
import type { StyleId } from "@/lib/brand/styles";

/**
 * `ownTheme`: the slide uses its own background (`d.theme`: espresso, ivory, or a photo or
 * video) instead of the carousel's default. Only card slides have one.
 * `stash`: what the slide held as other types, so changing its type and back restores it.
 */
type Base = { id: string; ownTheme?: boolean; stash?: Partial<Record<string, unknown>> };
export type Slide =
  | (Base & { kind: "cover"; d: ThumbnailDraft })
  | (Base & { kind: "text"; d: TextDraft })
  | (Base & { kind: "photo"; d: PhotoDraft })
  | (Base & { kind: "question"; d: QuestionDraft })
  | (Base & { kind: "giveaway"; d: GiveawayDraft })
  | (Base & { kind: "end"; d: EndDraft });

export type SlideKind = Slide["kind"];

export interface CarouselDraft {
  name: string;
  format: "post" | "square";
  /** Default look for card slides (covers and photo slides always use their photo). A slide can override it. */
  theme: Theme;
  /** Default font set for every slide; a slide can pick its own in its Text settings. */
  font?: FontId;
  /** Design style for this carousel; unset follows the brand kit. */
  style?: StyleId;
  numbers: boolean;
  /** Slide ids where numbering starts and ends (unset: the first and last slide). */
  numberStart?: string;
  numberEnd?: string;
  swipe: boolean;
  handle: string;
  slides: Slide[];
  active: number;
}

export const MAX_SLIDES = 20; // Instagram's limit

export const SLIDE_KINDS: { kind: SlideKind; label: string; hint: string }[] = [
  { kind: "cover", label: "Cover", hint: "Photo with a big title" },
  { kind: "text", label: "Text", hint: "A headline and text, no label" },
  { kind: "photo", label: "Photo", hint: "One full photo" },
  { kind: "question", label: "Question", hint: "Ask, poll, this or that, answer" },
  { kind: "giveaway", label: "Giveaway", hint: "Prize and how to enter" },
  { kind: "end", label: "End", hint: "Save, share, follow" },
];

export const newId = () => Math.random().toString(36).slice(2, 10);

const coverDefaults: ThumbnailDraft = { ...thumbnailDefaults, layout: "bottom", eyebrow: "Carousel", title: "Your carousel title", subtitle: "One line on what’s inside" };

/** A new slide of a kind, with the brand's handle and library photos in place of placeholders. */
export const makeSlide = (kind: SlideKind): Slide => brandify(freshSlide(kind));

function freshSlide(kind: SlideKind): Slide {
  const id = newId();
  switch (kind) {
    case "cover":
      return { id, kind, d: { ...coverDefaults } };
    case "text":
      return { id, kind, d: { ...plainText } };
    case "photo":
      return { id, kind, d: { ...photoDefaults } };
    case "question":
      return { id, kind, d: { ...questionDefaults, variant: "answer", eyebrow: "You asked", question: "Write the question here", answer: "Write your answer here." } };
    case "giveaway":
      return { id, kind, d: { ...giveawayDefaults } };
    case "end":
      return { id, kind, d: { ...endDefaults } };
  }
}

/** The words and main photo of any slide, so they can carry over when its type changes. */
function contentOf(s: Slide): { title: string; label: string; body: string; photo: Photo | null } {
  switch (s.kind) {
    case "cover":
      return { title: s.d.title, label: s.d.eyebrow, body: s.d.subtitle, photo: s.d.photo };
    case "text":
      return { title: s.d.heading, label: s.d.eyebrow, body: s.d.body, photo: s.d.inset ?? s.d.photo };
    case "photo":
      return { title: s.d.caption, label: s.d.label, body: "", photo: s.d.photo };
    case "question":
      return { title: s.d.question, label: "", body: s.d.answer, photo: s.d.photo ?? s.d.photoA };
    case "giveaway":
      return { title: s.d.headline, label: "", body: s.d.prize, photo: s.d.photo };
    case "end":
      return { title: s.d.headline, label: "", body: s.d.body, photo: s.d.photo };
  }
}

/**
 * The same slide as another type: same place in the carousel, with its words, photo and typeface
 * carried over where they fit. Switching back restores exactly what the slide had.
 */
export function changeKind(s: Slide, kind: SlideKind): Slide {
  if (s.kind === kind) return s;
  const { [kind]: saved, ...rest } = { ...s.stash, [s.kind]: s.d };
  const card = hasCardBackground({ kind } as Slide);
  const base = { id: s.id, ownTheme: card && hasCardBackground(s) ? s.ownTheme : undefined, stash: rest };
  if (saved) return { ...base, kind, d: saved } as Slide;

  const fresh = makeSlide(kind);
  const w = contentOf(s);
  const or = (v: string, fallback: string, max = Infinity) => (v.trim() && v.length <= max ? v : fallback);
  const firstLine = w.body.split("\n")[0].replace(/^[-•*]\s+/, "");
  // Typeface and chip size follow the slide; size and position suit each type, so they reset.
  const textLayout = s.d.textLayout?.font || s.d.textLayout?.chip ? { font: s.d.textLayout.font, chip: s.d.textLayout.chip } : undefined;
  // Card to card keeps the background (colour, or its own photo or video).
  const look = hasCardBackground(s) && card ? { theme: (s.d as TextDraft).theme, photo: (s.d as TextDraft).photo } : {};
  switch (fresh.kind) {
    case "cover":
      return { ...base, kind: "cover", d: { ...fresh.d, title: or(w.title, fresh.d.title, 60), eyebrow: w.label.slice(0, 24), subtitle: or(firstLine, "", 70), photo: w.photo ?? fresh.d.photo, textLayout } };
    case "text":
      return { ...base, kind: "text", d: { ...fresh.d, ...look, heading: or(w.title, fresh.d.heading, 80), eyebrow: w.label.slice(0, 24), body: or(w.body, fresh.d.body), textLayout } };
    case "photo":
      return { ...base, kind: "photo", d: { ...fresh.d, photo: w.photo ?? fresh.d.photo, label: w.label.slice(0, 30), caption: or(w.title, "", 90), textLayout } };
    case "question":
      return { ...base, kind: "question", d: { ...fresh.d, ...look, question: or(w.title, fresh.d.question), answer: or(w.body, fresh.d.answer), textLayout } };
    case "giveaway":
      return { ...base, kind: "giveaway", d: { ...fresh.d, ...look, textLayout } };
    case "end":
      return { ...base, kind: "end", d: { ...fresh.d, ...look, headline: or(w.title, fresh.d.headline, 40), body: or(w.body, fresh.d.body), textLayout } };
  }
}

/** A text slide with no label chip: just a headline and text. */
const plainText: TextDraft = { ...textDefaults, eyebrow: "", heading: "Your headline", body: "Your text. Start a line with - for a bullet point." };

export const PRESETS: { id: string; label: string; build: () => Pick<CarouselDraft, "name" | "slides"> }[] = [
  {
    // No Q&A, tips or end slide: a cover and plain slides to build from.
    id: "blank",
    label: "Blank",
    build: () => ({
      name: "Carousel",
      slides: [
        { id: newId(), kind: "cover", d: { ...coverDefaults, eyebrow: "", title: "Your title", subtitle: "" } },
        { id: newId(), kind: "text", d: { ...plainText } },
        { id: newId(), kind: "text", d: { ...plainText } },
      ],
    }),
  },
  {
    id: "qa",
    label: "Q&A",
    build: () => ({
      name: "Q&A",
      slides: [
        { id: newId(), kind: "cover", d: { ...coverDefaults, eyebrow: "Q&A", title: "You asked, we answered", subtitle: "Your most-asked questions" } },
        makeSlide("question"),
        makeSlide("question"),
        makeSlide("question"),
        makeSlide("end"),
      ],
    }),
  },
  {
    id: "tips",
    label: "Tips list",
    build: () => ({
      name: "Tips",
      slides: [
        { id: newId(), kind: "cover", d: { ...coverDefaults, eyebrow: "Save this", title: "Your tips title", subtitle: "Short line on what they’ll learn" } },
        ...[1, 2, 3].map((n) => ({ id: newId(), kind: "text" as const, d: { ...textDefaults, eyebrow: `Tip 0${n}` } })),
        makeSlide("end"),
      ],
    }),
  },
  {
    id: "giveaway",
    label: "Giveaway",
    build: () => ({
      name: "Giveaway",
      slides: [
        makeSlide("giveaway"),
        { id: newId(), kind: "photo", d: { ...photoDefaults, photo: null, label: "The prize", caption: "" } },
        { id: newId(), kind: "text", d: { ...textDefaults, eyebrow: "The rules", heading: "How the giveaway works", body: "- Write each rule on its own line\n- Say when it ends and who can enter\n- Explain how the winner is chosen and contacted" } },
        { id: newId(), kind: "end", d: { ...endDefaults, headline: "Good luck", body: "Winner announced in our stories. Follow @yourbrand so you don't miss it.", cta: "Tag a friend" } },
      ],
    }),
  },
  {
    id: "thisorthat",
    label: "This or that",
    build: () => ({
      name: "This or that",
      slides: [
        ...[1, 2, 3].map((): Slide => ({ id: newId(), kind: "question", d: { ...questionDefaults, variant: "thisorthat", eyebrow: "This or that", question: "" } })),
        makeSlide("end"),
      ],
    }),
  },
];

export const carouselDefaults: CarouselDraft = {
  format: "post",
  theme: "dark",
  numbers: true,
  swipe: true,
  handle: "@yourbrand",
  ...PRESETS[0].build(),
  active: 0,
};

/** Format with room kept at the bottom for the slide number. */
export function carouselFormat(c: Pick<CarouselDraft, "format" | "numbers" | "swipe">): Format {
  const f = FORMATS[c.format];
  return c.numbers || c.swipe ? { ...f, insetBottom: Math.round(56 * (f.w / 1080)) } : f;
}

/** Index of the first and last numbered slide. */
export function numberRange(c: Pick<CarouselDraft, "slides" | "numberStart" | "numberEnd">) {
  const at = (id: string | undefined, fallback: number) => {
    const j = id ? c.slides.findIndex((s) => s.id === id) : -1;
    return j < 0 ? fallback : j;
  };
  const first = at(c.numberStart, 0);
  const last = at(c.numberEnd, c.slides.length - 1);
  // A start after the end (after a reorder) falls back to numbering everything.
  return last < first ? { first: 0, last: c.slides.length - 1 } : { first, last };
}

/** "3 / 5" for slide i, or null when it isn't numbered. */
export function slideNumber(c: CarouselDraft, i: number): string | null {
  if (!c.numbers) return null;
  const { first, last } = numberRange(c);
  if (i < first || i > last || last === first) return null;
  return `${i - first + 1} / ${last - first + 1}`;
}

/**
 * With the "Photo" background, card slides without their own photo borrow the carousel's first
 * photo. Videos aren't borrowed, so one video doesn't turn every slide into a video.
 */
function fallbackPhoto(c: CarouselDraft): Photo | null {
  for (const s of c.slides) if ("photo" in s.d && s.d.photo && !s.d.photo.video) return s.d.photo;
  return null;
}

/** The background a card slide actually uses: its own, or the carousel's default. */
export function slideTheme(s: Slide, c: CarouselDraft): Theme {
  return s.kind !== "cover" && s.kind !== "photo" && s.ownTheme ? s.d.theme : c.theme;
}

/** Slides whose background can be set per slide. */
export const hasCardBackground = (s: Slide) => s.kind !== "cover" && s.kind !== "photo";

const key = (p: Photo | null | undefined) => (p ? mediaKey(p) : undefined);

/** The photo or video behind the slide's text, as drawn (null on plain backgrounds). */
function backgroundOf(s: Slide, c: CarouselDraft): Photo | null {
  if (s.kind === "cover" || s.kind === "photo") return s.d.photo;
  if (slideTheme(s, c) !== "photo") return null;
  // A slide set to "Photo" on its own needs its own photo; the default look can borrow the first one.
  return s.ownTheme ? s.d.photo : (s.d.photo ?? fallbackPhoto(c));
}

/**
 * Every video on the slide, main one first (the background, else the first other one). Slides
 * with any video export as MP4; the main video sets the length and supplies the sound.
 */
export function slideVideos(s: Slide, c: CarouselDraft): Photo[] {
  const all: (Photo | null | undefined)[] = [backgroundOf(s, c)];
  if (s.kind === "text") {
    // Only the standard, split and custom layouts show the slide's own photo; split shows it instead of the background.
    const v = s.d.variant ?? "standard";
    if (v === "split" && s.d.inset) all[0] = s.d.inset;
    else if (v === "standard") all.push(s.d.inset);
    else if (v === "custom") all.push(s.d.inset, ...(s.d.photos ?? []));
  }
  if (s.kind === "cover" && s.d.layout === "custom") all.push(...(s.d.photos ?? []));
  if (s.kind === "question" && s.d.variant === "thisorthat") all.push(s.d.photoA, s.d.photoB);
  return all.filter((p): p is Photo => Boolean(p?.video));
}

export function slidePhotos(s: Slide, c: CarouselDraft): (string | undefined)[] {
  const main = key(backgroundOf(s, c));
  switch (s.kind) {
    case "text":
      return [main, key(s.d.inset), ...(s.d.photos ?? []).map(key)];
    case "cover":
      return [main, ...(s.d.photos ?? []).map(key)];
    case "question":
      return [main, ...(s.d.variant === "thisorthat" ? [key(s.d.photoA), key(s.d.photoB)] : [])];
    default:
      return [main];
  }
}

/** Draw slide `i` of the carousel, then its number / swipe hint, in the carousel's design style. */
export function renderSlide(ctx: CanvasRenderingContext2D, c: CarouselDraft, i: number, a: Assets): string[] {
  return withStyle(c.style, () => drawSlide(ctx, c, i, a));
}

function drawSlide(ctx: CanvasRenderingContext2D, c: CarouselDraft, i: number, a: Assets): string[] {
  const raw = c.slides[i];
  if (!raw) return [];
  // Slides without their own typeface use the carousel's.
  const s = { ...raw, d: { ...raw.d, textLayout: { ...raw.d.textLayout, font: raw.d.textLayout?.font ?? c.font ?? DEFAULT_FONT } } } as Slide;
  const f = carouselFormat(c);
  const theme = slideTheme(s, c);
  let warnings: string[];
  switch (s.kind) {
    case "cover":
      // A cover follows the carousel's style, even if it came from the thumbnail tool with its own.
      warnings = renderThumbnail(ctx, f, { ...s.d, style: undefined }, a);
      break;
    case "photo":
      warnings = renderPhoto(ctx, f, s.d, a);
      break;
    case "text":
      warnings = renderText(ctx, f, { ...s.d, theme, photo: backgroundOf(s, c) }, a);
      break;
    case "end":
      warnings = renderEnd(ctx, f, { ...s.d, theme, photo: backgroundOf(s, c) }, a);
      break;
    case "giveaway":
      warnings = renderGiveaway(ctx, f, { ...s.d, theme, photo: backgroundOf(s, c) }, a);
      break;
    case "question":
      warnings = renderQuestion(ctx, f, { ...s.d, theme, photo: backgroundOf(s, c), footer: c.handle }, a);
      break;
  }
  if (hasCardBackground(s) && theme === "photo" && !backgroundOf(s, c)) warnings = [...warnings, "Add a photo or video for this slide's background."];

  const n = c.slides.length;
  const showSwipe = c.swipe && i === 0 && n > 1;
  const number = slideNumber(c, i);
  if (showSwipe || number) {
    // Covers on a light panel (the type and framed layouts) get the light treatment too.
    const lightCover = s.kind === "cover" && (s.d.layout === "type" || s.d.layout === "framed") && s.d.panel === "light";
    // Custom layouts bring their own background.
    const custom = s.kind === "text" && s.d.variant === "custom" ? s.d.custom : s.kind === "cover" && s.d.layout === "custom" ? s.d.custom : undefined;
    // Custom layouts can put anything at the bottom, so read what's actually there.
    const strip = Math.round(Math.min(f.w, f.h) * 0.075);
    const light = custom ? toneAt(ctx, f.w * 0.3, f.h - strip - 46 * (f.w / 1080), f.w * 0.4, 56 * (f.w / 1080)) === "light" : (hasCardBackground(s) && onLight(theme)) || lightCover;
    const { first, last } = numberRange(c);
    pager(ctx, a, f.w, f.h, { swipe: showSwipe, index: i - first, count: last - first + 1, tone: light ? "light" : "dark" });
  }
  if (c.slides.length > MAX_SLIDES) warnings = [...warnings, `Instagram allows up to ${MAX_SLIDES} slides.`];
  return warnings;
}

/** Append a slide to the saved carousel draft (used by "Add to carousel" in the other tools). */
export function addToSavedCarousel(slide: Slide) {
  const key = studioKey("carousel");
  let c: CarouselDraft = carouselDefaults;
  try {
    const saved = localStorage.getItem(key);
    if (saved) c = { ...carouselDefaults, ...JSON.parse(saved) };
  } catch {}
  // Insert before a closing "End" slide, if there is one.
  const last = c.slides[c.slides.length - 1];
  const at = last?.kind === "end" ? c.slides.length - 1 : c.slides.length;
  const slides = [...c.slides.slice(0, at), slide, ...c.slides.slice(at)];
  try {
    localStorage.setItem(key, JSON.stringify({ ...c, slides, active: at }));
  } catch {}
}
