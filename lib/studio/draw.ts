import { DEFAULT_FONT, FONT_SETS, type FontId } from "./fonts";
import { contrast, hexToRgb, rgba } from "@/lib/color";
import type { StudioColors, StudioTheme } from "@/lib/brand/theme";

/**
 * Canvas toolkit for the studio. Templates draw straight onto a <canvas>, so the preview
 * and the exported PNG are the same pixels. Every colour comes from the active brand's theme
 * (lib/brand/theme.ts), applied with `applyTheme` before anything renders, so one set of
 * templates serves every brand.
 */
export const COLORS: StudioColors = {
  dark: "#1A1A1A",
  page: "#F7F5F2",
  raised: "#FBFAF8",
  muted: "#E4E0DA",
  accent: "#C7AD8C",
  accentHi: "#C7AD8C",
  accentMid: "#C7AD8C",
  accentLo: "#C7AD8C",
  accentText: "#6B523E",
  accentLine: "#9B8064",
  stone: "#5C5650",
  rule: "#DDD8D0",
  secondary: "#6B523E",
  white: "#FFFFFF",
};

let active: StudioTheme | null = null;

/** Switches every template to a brand's colours, logo and corner style. Idempotent. */
export function applyTheme(theme: StudioTheme) {
  Object.assign(COLORS, theme.colors);
  active = theme;
}
export const activeTheme = () => active;

let radiusOverride: number | null = null;
/** Used by `withStyle` (lib/studio/style.ts) while a design renders in a style other than the brand's. */
export function overrideRadius(r: number | null) {
  radiusOverride = r;
}

/** Corner radius scaled for the brand (sharp brands get near-square corners). */
export const rad = (r: number) => r * (radiusOverride ?? active?.radius ?? 1);

/** Minimum photo shading strengths behind text: keep white text at AA on bright photos. */
export const scrim = { behindText: 0.78, header: 0.6, wash: 0.66 } as const;
const minTextAlpha = { onLight: 0.7, onDark: 0.7 } as const;
const glassTokens = {
  light: { tintAlpha: 0.78, border: 0.85, blur: 20 },
  dark: { tintAlpha: 0.6, border: 0.24, blur: 18 },
} as const;

/** Dark colour at an opacity — photo shading, shadows. */
export const shade = (alpha: number) => rgba(COLORS.dark, alpha);
/** White at an opacity — highlights, glass edges. */
export const light = (alpha: number) => rgba(COLORS.white, alpha);
export const SCRIM = scrim;

export type Theme = "photo" | "dark" | "light";

/** The part of an uploaded video a slide uses, in seconds. */
export interface VideoClip {
  start: number;
  length: number;
  /** Length of the whole source video. */
  duration: number;
  sound: boolean;
}

/** A photo (or video) placed in a frame: focal point (0–1) and zoom (1 = just covers). */
export interface Photo {
  src: string;
  x: number;
  y: number;
  zoom: number;
  /** Set when the background is a video: the still frame shown is the clip's first. */
  video?: VideoClip;
}

/** Anything a template can draw as a photo: a photo, a video frame, or a playing video. */
export type Drawable = HTMLImageElement | HTMLCanvasElement | HTMLVideoElement;

export interface Assets {
  display: string;
  sans: string;
  /** Keyed by mediaKey(photo). */
  images: Map<string, Drawable>;
  /** Loaded families for each font set; `display`/`sans` above are the ones in use. */
  fontSets: Record<FontId, { display: string; sans: string }>;
  /** The brand logo for dark backgrounds and for light ones; null when the brand has none. */
  emblemLight: Drawable | null;
  emblemDark: Drawable | null;
}

const cache = new Map<string, Promise<HTMLImageElement>>();

/** Asset key for a photo. Videos are keyed by their clip start, so the still frame follows the trim. */
export const mediaKey = (p: Photo) => (p.video ? `${p.src}#t=${p.video.start.toFixed(2)}` : p.src);
const VIDEO_KEY = /#t=([\d.]+)$/;

/** The loaded image (or video frame) for a photo. */
export const media = (a: Assets, p: Photo | null | undefined) => (p ? a.images.get(mediaKey(p)) : undefined);

const frames = new Map<string, Promise<HTMLCanvasElement>>();

/** One frame of a video, as a canvas, for previews and thumbnails. */
export function loadVideoFrame(key: string): Promise<HTMLCanvasElement> {
  if (!frames.has(key)) {
    const [, t] = key.match(VIDEO_KEY) ?? [, "0"];
    const src = key.replace(VIDEO_KEY, "");
    frames.set(
      key,
      new Promise((resolve, reject) => {
        const v = document.createElement("video");
        v.muted = true;
        v.playsInline = true;
        v.preload = "auto";
        const fail = () => {
          frames.delete(key);
          reject(new Error("Couldn't read that video in this browser. Try an MP4, or use Safari or Chrome."));
        };
        v.onerror = fail;
        v.onloadeddata = () => {
          v.onseeked = () => {
            const c = document.createElement("canvas");
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            c.getContext("2d")!.drawImage(v, 0, 0);
            v.removeAttribute("src");
            v.load();
            resolve(c);
          };
          v.currentTime = Math.min(Number(t), Math.max(0, v.duration - 0.05));
        };
        v.src = src;
      }),
    );
  }
  return frames.get(key)!;
}

/** Pixel size of anything drawable. */
export function dims(img: Drawable) {
  if (img instanceof HTMLImageElement) return { w: img.naturalWidth, h: img.naturalHeight };
  if (img instanceof HTMLVideoElement) return { w: img.videoWidth, h: img.videoHeight };
  return { w: img.width, h: img.height };
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  if (!cache.has(src)) {
    cache.set(
      src,
      new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => resolve(img);
        img.onerror = () => {
          cache.delete(src);
          reject(new Error(`Couldn't load ${src}`));
        };
        img.src = src;
      }),
    );
  }
  return cache.get(src)!;
}

/** Gives an SVG an explicit pixel size that keeps its viewBox aspect ratio. */
function sizeSvg(text: string, size: number) {
  const open = text.match(/<svg\b[^>]*>/i)?.[0];
  if (!open) return text;
  const vb = open.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  const ratio = vb ? Number(vb[1]) / Number(vb[2]) || 1 : 1;
  const [w, h] = ratio >= 1 ? [size, size / ratio] : [size * ratio, size];
  const cleaned = open.replace(/\s(width|height)\s*=\s*["'][^"']*["']/gi, "");
  return text.replace(open, cleaned.replace(/<svg/i, `<svg width="${Math.round(w)}" height="${Math.round(h)}"`));
}

/** SVGs without width/height don't draw reliably everywhere; give them an intrinsic size. */
async function loadSvg(src: string, size = 400): Promise<HTMLImageElement> {
  const key = `svg:${src}`;
  if (!cache.has(key)) {
    cache.set(
      key,
      fetch(src)
        .then((r) => r.text())
        .then((t) => loadImage(URL.createObjectURL(new Blob([sizeSvg(t, size)], { type: "image/svg+xml" })))),
    );
  }
  return cache.get(key)!;
}

/** White silhouette of an image (for logos on dark backgrounds). */
function whiten(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth || 400;
  c.height = img.naturalHeight || 400;
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0, c.width, c.height);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = "#FFFFFF";
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

const loadLogo = (src: string) => (/\.svg(\?|$)/i.test(src) ? loadSvg(src, 800) : loadImage(src));

async function loadLogos(): Promise<[Drawable | null, Drawable | null]> {
  const logo = active?.logo;
  if (!logo) return [null, null];
  const base = await loadLogo(logo.src).catch(() => null);
  if (!base) return [null, null];
  if (logo.onDark === "custom" && logo.darkSrc) return [await loadLogo(logo.darkSrc).catch(() => whiten(base)), base];
  return [logo.onDark === "original" ? base : whiten(base), base];
}

export async function loadAssets(srcs: (string | undefined | null)[]): Promise<Assets> {
  // The studio's extra fonts are defined on its wrapper; the brand fonts on <html>.
  const css = getComputedStyle(document.querySelector("[data-studio-fonts]") ?? document.documentElement);
  const family = (v: string) => css.getPropertyValue(v).trim();
  const display = family("--font-display-face") || "sans-serif";
  const sans = family("--font-body-face") || "sans-serif";
  const fontSets = Object.fromEntries(
    FONT_SETS.map((s) => [s.id, { display: family(s.display) || display, sans: family(s.body) || sans }]),
  ) as Assets["fontSets"];
  const heads = [...new Set(Object.values(fontSets).map((s) => s.display))];
  await Promise.all(
    [...heads.flatMap((h) => [`800 80px ${h}`, `700 80px ${h}`, `600 80px ${h}`, `500 80px ${h}`]), `400 40px ${sans}`, `500 40px ${sans}`, `600 40px ${sans}`].map((f) =>
      document.fonts.load(f).catch(() => null),
    ),
  );
  const unique = [...new Set(srcs.filter((s): s is string => Boolean(s)))];
  const images = new Map<string, Drawable>();
  await Promise.all(
    unique.map(async (s) => {
      const img = await (VIDEO_KEY.test(s) ? loadVideoFrame(s) : loadImage(s)).catch(() => null);
      if (img) images.set(s, img);
    }),
  );
  const [emblemLight, emblemDark] = await loadLogos();
  return { display, sans, images, emblemLight, emblemDark, fontSets };
}

export const font = (weight: number, size: number, family: string) => `${weight} ${Math.round(size)}px ${family}`;

export function tracking(ctx: CanvasRenderingContext2D, px: number) {
  if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${px}px`;
}

const supportsFilter = () => typeof CanvasRenderingContext2D !== "undefined" && "filter" in CanvasRenderingContext2D.prototype;

/** Draw an image to cover a rectangle, honouring focal point and zoom (like object-position). */
export function cover(ctx: CanvasRenderingContext2D, img: Drawable, x: number, y: number, w: number, h: number, p: Pick<Photo, "x" | "y" | "zoom">) {
  const { w: iw, h: ih } = dims(img);
  if (!iw || !ih) return;
  const s = Math.max(w / iw, h / ih) * Math.max(1, p.zoom);
  const dw = iw * s;
  const dh = ih * s;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, x + (w - dw) * p.x, y + (h - dh) * p.y, dw, dh);
  ctx.restore();
}

/** Split text into lines that fit maxW (respects manual line breaks). */
export function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = "";
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width <= maxW || !line) line = test;
      else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}

export interface TextStyle {
  weight: number;
  family: string;
  /** Letter-spacing in em. */
  track?: number;
  upper?: boolean;
}

/** Largest size between max and min at which the text fits in maxLines lines of maxW. */
export function fit(ctx: CanvasRenderingContext2D, raw: string, st: TextStyle & { max: number; min: number; maxW: number; maxLines: number }) {
  const text = st.upper ? raw.toUpperCase() : raw;
  let size = st.max;
  for (;;) {
    ctx.font = font(st.weight, size, st.family);
    tracking(ctx, (st.track ?? 0) * size);
    const lines = wrap(ctx, text, st.maxW);
    const fits = lines.length <= st.maxLines && lines.every((l) => ctx.measureText(l).width <= st.maxW);
    if (fits || size <= st.min) {
      tracking(ctx, 0);
      return { size, lines: fits ? lines : lines.slice(0, st.maxLines), overflow: !fits };
    }
    size = Math.max(st.min, size - Math.max(1, size * 0.04));
  }
}

export interface Lines {
  lines: string[];
  size: number;
  lineHeight: number;
  style: TextStyle;
}

export const linesHeight = (l: Lines) => (l.lines.length ? l.size * (1 + (l.lines.length - 1) * l.lineHeight) : 0);

/* ───────── Live contrast check ─────────
   While a template renders inside `checkContrast`, every text block measures the pixels behind it
   (photo, scrim, glass…) before it's drawn, and reports anything below WCAG AA. */
export interface ContrastIssue {
  text: string;
  ratio: number;
  need: number;
}
let issues: ContrastIssue[] | null = null;

export function checkContrast<T>(render: () => T): { result: T; issues: ContrastIssue[] } {
  issues = [];
  try {
    const result = render();
    return { result, issues };
  } finally {
    issues = null;
  }
}

function parseFill(fill: string | CanvasGradient): [number, number, number, number] {
  if (typeof fill !== "string") return [...hexToRgb(COLORS.accentMid), 1]; // gloss text: judge by its mid-tone
  if (fill.startsWith("#")) return [...hexToRgb(fill), 1];
  const m = fill.match(/rgba?\(([^)]+)\)/);
  const p = m ? m[1].split(",").map(Number) : [0, 0, 0, 1];
  return [p[0], p[1], p[2], p[3] ?? 1];
}

function measureBehind(ctx: CanvasRenderingContext2D, l: Lines, x: number, y: number, align: CanvasTextAlign, fill: string | CanvasGradient) {
  if (!issues || !l.lines.length) return;
  const widths = l.lines.map((line) => ctx.measureText(l.style.upper ? line.toUpperCase() : line).width);
  const w = Math.max(...widths);
  const x0 = Math.max(0, Math.round(align === "center" ? x - w / 2 : align === "right" ? x - w : x));
  const y0 = Math.max(0, Math.round(y));
  const h = Math.round(l.size * (1 + (l.lines.length - 1) * l.lineHeight));
  const cw = Math.min(Math.round(w), ctx.canvas.width - x0);
  const ch = Math.min(h, ctx.canvas.height - y0);
  if (cw < 2 || ch < 2) return;
  const data = ctx.getImageData(x0, y0, cw, ch).data;
  const [fr, fg, fb, fa] = parseFill(fill);
  const ratios: number[] = [];
  const step = Math.max(2, Math.floor(Math.min(cw, ch) / 8));
  for (let yy = 0; yy < ch; yy += step)
    for (let xx = 0; xx < cw; xx += step) {
      const i = (yy * cw + xx) * 4;
      const bg: [number, number, number] = [data[i], data[i + 1], data[i + 2]];
      const text: [number, number, number] = [fr * fa + bg[0] * (1 - fa), fg * fa + bg[1] * (1 - fa), fb * fa + bg[2] * (1 - fa)];
      ratios.push(contrast(text, bg));
    }
  ratios.sort((a, b) => a - b);
  const ratio = ratios[Math.floor(ratios.length * 0.1)] ?? 21;
  const need = l.size >= ctx.canvas.width * 0.04 ? 3 : 4.5; // ≈ 18pt+ when the post is seen on a phone
  if (ratio < need) issues.push({ text: l.lines[0].slice(0, 28), ratio: Math.round(ratio * 10) / 10, need });
}

/** Draw lines with their top at y. fill may be a colour or gradient. */
export function drawLines(ctx: CanvasRenderingContext2D, l: Lines, x: number, y: number, fill: string | CanvasGradient, align: CanvasTextAlign = "left") {
  ctx.save();
  ctx.font = font(l.style.weight, l.size, l.style.family);
  tracking(ctx, (l.style.track ?? 0) * l.size);
  ctx.textAlign = align;
  ctx.textBaseline = "top";
  measureBehind(ctx, l, x, y, align, fill);
  ctx.fillStyle = fill;
  l.lines.forEach((line, i) => ctx.fillText(l.style.upper ? line.toUpperCase() : line, x, y + i * l.size * l.lineHeight));
  ctx.restore();
}

/** Measure wrapped text at a fixed size. */
export function measureLines(ctx: CanvasRenderingContext2D, text: string, style: TextStyle, size: number, maxW: number, lineHeight: number, maxLines = 99): Lines & { overflow: boolean } {
  ctx.font = font(style.weight, size, style.family);
  tracking(ctx, (style.track ?? 0) * size);
  const all = text.trim() ? wrap(ctx, style.upper ? text.toUpperCase() : text, maxW) : [];
  tracking(ctx, 0);
  return { lines: all.slice(0, maxLines), size, lineHeight, style, overflow: all.length > maxLines };
}

export function textWidth(ctx: CanvasRenderingContext2D, text: string, style: TextStyle, size: number) {
  ctx.font = font(style.weight, size, style.family);
  tracking(ctx, (style.track ?? 0) * size);
  const w = ctx.measureText(style.upper ? text.toUpperCase() : text).width;
  tracking(ctx, 0);
  return w;
}

/** Accent gloss (flat for brands without the gloss finish): vertical gradient for pills, numbers and poster text. */
export function gloss(ctx: CanvasRenderingContext2D, y0: number, y1: number) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, COLORS.accentHi);
  g.addColorStop(0.55, COLORS.accentMid);
  g.addColorStop(1, COLORS.accentLo);
  return g;
}

export function accentRule(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, COLORS.accent);
  g.addColorStop(1, COLORS.accentLine);
  ctx.save();
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rad(h / 2));
  ctx.fill();
  ctx.restore();
}

/** Copy of the canvas so far, used as the backdrop that glass panels blur. */
export function snapshot(ctx: CanvasRenderingContext2D) {
  const c = document.createElement("canvas");
  c.width = ctx.canvas.width;
  c.height = ctx.canvas.height;
  c.getContext("2d")!.drawImage(ctx.canvas, 0, 0);
  return c;
}

/** Frosted glass panel. "dark" sits on photos/espresso, "light" on ivory. */
export function glass(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, tone: "dark" | "light", backdrop?: HTMLCanvasElement) {
  const s = ctx.canvas.width / 1080;
  ctx.save();
  const t = tone === "dark" ? { ...glassTokens.dark, tint: COLORS.dark } : { ...glassTokens.light, tint: COLORS.raised };
  r = rad(r);
  if (tone === "light") {
    ctx.shadowColor = shade(0.22);
    ctx.shadowBlur = 50 * s;
    ctx.shadowOffsetY = 18 * s;
  }
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = rgba(t.tint, t.tintAlpha);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.clip();
  if (backdrop && tone === "dark" && supportsFilter()) {
    ctx.filter = `blur(${Math.round(t.blur * 1.2 * s)}px)`;
    ctx.drawImage(backdrop, 0, 0);
    ctx.filter = "none";
    ctx.fillStyle = rgba(t.tint, t.tintAlpha);
    ctx.fillRect(x, y, w, h);
  }
  const sheen = ctx.createLinearGradient(0, y, 0, y + h * 0.5);
  sheen.addColorStop(0, light(tone === "dark" ? 0.14 : 0.7));
  sheen.addColorStop(1, light(0));
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, w, h);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5, r);
  ctx.lineWidth = Math.max(1.5, 2 * s);
  ctx.strokeStyle = light(t.border);
  ctx.stroke();
  ctx.restore();
}

/** Accent pill (glossy with a white top highlight when the brand uses the gloss finish). */
export function glossPill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const r = rad(h / 2);
  ctx.save();
  ctx.shadowColor = rgba(COLORS.accentLine, 0.55);
  ctx.shadowBlur = h * 0.5;
  ctx.shadowOffsetY = h * 0.18;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = gloss(ctx, y, y + h);
  ctx.fill();
  ctx.restore();
  if (active?.finish !== "gloss") return;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 1, y + 1, w - 2, h - 2, r);
  ctx.lineWidth = 2;
  ctx.strokeStyle = light(0.56);
  ctx.stroke();
  ctx.restore();
}

/**
 * Logo box for a design's logo `size`. TNC's emblem was round, so templates think in squares;
 * a wide wordmark keeps about the same visual weight by trading height for width.
 */
function logoBox(a: Assets, size: number) {
  const img = a.emblemDark ?? a.emblemLight;
  const { w, h } = img ? dims(img) : { w: 1, h: 1 };
  const ratio = Math.min(Math.max(w && h ? w / h : 1, 0.4), LOGO_MAX_ASPECT);
  const dh = ratio > 1 ? size / Math.sqrt(ratio) : size;
  return { w: dh * ratio, h: dh };
}
const LOGO_MAX_ASPECT = 5;

/** Width the logo takes for a design's logo `size`. */
export const logoWidth = (a: Assets, size: number) => logoBox(a, size).w;

/** Draws the brand logo at x, vertically centred in a `size`-tall slot (nothing if the brand has no logo). */
export function emblem(ctx: CanvasRenderingContext2D, a: Assets, tone: "light" | "dark", x: number, y: number, size: number) {
  const img = tone === "light" ? a.emblemLight : a.emblemDark;
  if (!img) return;
  const b = logoBox(a, size);
  ctx.drawImage(img, x, y + (size - b.h) / 2, b.w, b.h);
}

/** Full-canvas background for a theme. Photo themes get an espresso wash for legibility. */
export function background(ctx: CanvasRenderingContext2D, W: number, H: number, theme: Theme, photo: Photo | null, a: Assets, wash: number = scrim.wash) {
  const img = media(a, photo);
  if (theme === "photo" && img && photo) {
    cover(ctx, img, 0, 0, W, H, photo);
    ctx.fillStyle = shade(Math.max(wash, scrim.wash));
    ctx.fillRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, H * 0.45, 0, H);
    g.addColorStop(0, shade(0));
    g.addColorStop(1, shade(0.6));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    return;
  }
  if (theme === "light") {
    ctx.fillStyle = COLORS.page;
    ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W * 0.85, H * 0.1, 0, W * 0.85, H * 0.1, Math.max(W, H) * 0.9);
    g.addColorStop(0, light(0.9));
    g.addColorStop(1, rgba(COLORS.muted, 0.55));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    return;
  }
  ctx.fillStyle = COLORS.dark;
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W * 0.8, H * 0.05, 0, W * 0.8, H * 0.05, Math.max(W, H) * 0.85);
  g.addColorStop(0, rgba(COLORS.accent, 0.28));
  g.addColorStop(0.55, rgba(COLORS.accentLine, 0.08));
  g.addColorStop(1, shade(0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

export const onLight = (theme: Theme) => theme === "light";
/** Text colour for a theme; alpha is floored at the design system's minimum for readable text. */
export const ink = (theme: Theme, alpha = 1) => (onLight(theme) ? shade(Math.max(alpha, minTextAlpha.onLight)) : light(Math.max(alpha, minTextAlpha.onDark)));

/** Placeholder fill when a photo slot is empty. */
export function emptySlot(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, COLORS.page);
  g.addColorStop(1, COLORS.muted);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

/** Vertical stack of measured blocks: returns total height and a draw(y) function. */
export interface Block {
  h: number;
  draw: (y: number) => void;
}

export function stack(items: (Block | false | null | undefined | "" | 0)[], gap: number) {
  const blocks = items.filter((b): b is Block => Boolean(b) && (b as Block).h > 0);
  const h = blocks.reduce((t, b) => t + b.h, 0) + gap * Math.max(0, blocks.length - 1);
  return {
    h,
    draw(y: number) {
      let cy = y;
      for (const b of blocks) {
        b.draw(cy);
        cy += b.h + gap;
      }
    },
  };
}

/* ───────── Text layout: size, position and alignment set per design ───────── */

export type TextPosition = "top" | "middle" | "bottom";
export type TextAlign = "left" | "center";

/** Optional overrides; anything left out uses the template's own default. */
/** The assets with a font set's families as `display` and `sans`, so templates need no other change. */
export function withFont(a: Assets, id: FontId | undefined): Assets {
  const set = a.fontSets?.[id ?? DEFAULT_FONT];
  return set ? { ...a, display: set.display, sans: set.sans } : a;
}

export interface TextLayout {
  /** Font set for the design's text (lib/studio/fonts.ts). */
  font?: FontId;
  /** Multiplies every text size in the design (1 = as designed). */
  size?: number;
  position?: TextPosition;
  /** Fine-tune, as a fraction of the height (negative moves up). */
  nudge?: number;
  align?: TextAlign;
  /** Scales the label chip (pill and text) on top of the text size (1 = as designed). */
  chip?: number;
}

export const TEXT_SIZE = { min: 0.5, max: 1.5 };
export const CHIP_SIZE = { min: 0.6, max: 1.8 };
export const NUDGE_MAX = 0.2;

export function resolveLayout(l: TextLayout | undefined, def: { position: TextPosition; align?: TextAlign }) {
  return {
    size: Math.min(TEXT_SIZE.max, Math.max(TEXT_SIZE.min, l?.size ?? 1)),
    chip: Math.min(CHIP_SIZE.max, Math.max(CHIP_SIZE.min, l?.chip ?? 1)),
    position: l?.position ?? def.position,
    nudge: Math.min(NUDGE_MAX, Math.max(-NUDGE_MAX, l?.nudge ?? 0)),
    align: l?.align ?? def.align ?? "left",
  };
}
export type ResolvedLayout = ReturnType<typeof resolveLayout>;

/** Top of a text block of height h inside the safe band, honouring position and fine-tune. */
export function placeY(band: { top: number; bottom: number }, h: number, l: ResolvedLayout, H: number) {
  const base = l.position === "top" ? band.top : l.position === "bottom" ? band.bottom - h : band.top + Math.max(0, (band.bottom - band.top - h) / 2);
  return Math.round(base + l.nudge * H);
}

/** Warning when a moved or enlarged block leaves the safe area. */
export function bandWarning(band: { top: number; bottom: number }, y: number, h: number): string | null {
  if (y < band.top - 2) return "Text runs into the top edge. Move it down or make it smaller.";
  if (y + h > band.bottom + 2) return "Text runs into the bottom edge. Move it up or make it smaller.";
  return null;
}

/* ───────── Logo (the brand logo): visibility, size and position set per design ───────── */

/** "inline" = the design's own spot inside the text block (end and giveaway slides). */
export type LogoPlace = "inline" | "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-right";

export interface LogoLayout {
  show?: boolean;
  /** Multiplies the design's logo size (1 = as designed). */
  size?: number;
  place?: LogoPlace;
}

export const LOGO_SIZE = { min: 0.5, max: 2 };

export function resolveLogo(l: LogoLayout | undefined, def: { show: boolean; place: LogoPlace }) {
  return {
    show: l?.show ?? def.show,
    size: Math.min(LOGO_SIZE.max, Math.max(LOGO_SIZE.min, l?.size ?? 1)),
    place: l?.place ?? def.place,
    /** True when nothing was changed, so the design can keep its exact original placement. */
    isDefault: (l?.place ?? def.place) === def.place && (l?.size ?? 1) === 1,
  };
}

/** Draws the emblem at one of the corner / edge spots of `area` (usually the safe band and side margins). */
export function placeLogo(ctx: CanvasRenderingContext2D, a: Assets, tone: "light" | "dark", area: { left: number; right: number; top: number; bottom: number }, size: number, place: LogoPlace) {
  if (place === "inline") return;
  const w = logoWidth(a, size);
  const x = place.endsWith("left") ? area.left : place.endsWith("right") ? area.right - w : (area.left + area.right - w) / 2;
  const y = place.startsWith("top") ? area.top : area.bottom - size;
  emblem(ctx, a, tone, x, y, size);
}
