import { mix, rgba } from "@/lib/color";
import { styleRadius, type StyleId } from "@/lib/brand/styles";
import {
  COLORS,
  activeTheme,
  background,
  cover,
  drawLines,
  emptySlot,
  glass,
  gloss,
  glossPill,
  light,
  media,
  overrideRadius,
  rad,
  scrim,
  shade,
  snapshot,
  textWidth,
  type Assets,
  type Block,
  type Drawable,
  type Photo,
  type TextStyle,
  type Theme,
} from "./draw";

/**
 * Style-aware drawing. Templates decide layout (what goes where, how big); these functions
 * decide how each piece looks in the brand's design style (lib/brand/styles.ts): the
 * background, labels, cards, buttons, number badges, dividers, bullets, photo frames and
 * slide numbers. "glass" is the original look, drawn exactly as before.
 *
 * Contrast rules still hold in every style: text sits on `dark`/`page` (or shaded photos), or
 * on `accentMid` with `dark` text. Plain `accent` and `secondary` are only used for shapes.
 */

/** "dark": a dark or photo background (light text). "light": the page colour (dark text). */
export type Tone = "dark" | "light";
export const toneOf = (theme: Theme): Tone => (theme === "light" ? "light" : "dark");

let styleOverride: StyleId | null = null;

/** The design style everything is drawn in: a design's own choice while it renders, else the brand's. */
export const styleId = (): StyleId => styleOverride ?? activeTheme()?.style ?? "glass";

/**
 * Renders in another design style (a post that doesn't use the brand's default). Corners follow
 * that style's rule applied to the kit's own corner setting. Nesting is fine; unset or the
 * brand's own style changes nothing.
 */
export function withStyle<T>(id: StyleId | undefined, render: () => T): T {
  const theme = activeTheme();
  if (!id || (id === theme?.style && styleOverride === null)) return render();
  const prev = styleOverride;
  styleOverride = id;
  overrideRadius(id === theme?.style ? null : styleRadius(id, theme?.baseRadius ?? 1));
  try {
    return render();
  } finally {
    styleOverride = prev;
    overrideRadius(prev && prev !== theme?.style ? styleRadius(prev, theme?.baseRadius ?? 1) : null);
  }
}

/** System monospace for the tech style's labels and numbers (no font download needed). */
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace';

/** Text colour on a tone. */
const inkOn = (t: Tone) => (t === "dark" ? COLORS.white : COLORS.dark);
/** Accent as text on a tone (both pass AA by construction in buildColors). */
const accentOn = (t: Tone) => (t === "dark" ? COLORS.accentMid : COLORS.accentText);
/** Accent for shapes only. */
const decoOn = (t: Tone) => (t === "dark" ? COLORS.accentMid : COLORS.accent);
/** Outline and hard-shadow colour: whatever stands out most from the background. */
const edgeOn = (t: Tone) => (t === "dark" ? COLORS.white : COLORS.dark);

/* ───────── Type ───────── */

interface Spec {
  /** Poster titles in caps: always, never, or as the kit says. */
  upper: boolean | "kit";
  posterWeight: number;
  posterTrack: number;
  headWeight: number;
  headTrack: number;
}

const SPEC: Record<StyleId, Spec> = {
  glass: { upper: true, posterWeight: 700, posterTrack: 0.005, headWeight: 600, headTrack: -0.02 },
  editorial: { upper: "kit", posterWeight: 500, posterTrack: -0.025, headWeight: 500, headTrack: -0.02 },
  minimal: { upper: "kit", posterWeight: 600, posterTrack: -0.035, headWeight: 600, headTrack: -0.03 },
  bold: { upper: true, posterWeight: 800, posterTrack: -0.01, headWeight: 700, headTrack: -0.02 },
  tech: { upper: "kit", posterWeight: 700, posterTrack: -0.035, headWeight: 600, headTrack: -0.025 },
  playful: { upper: "kit", posterWeight: 800, posterTrack: -0.015, headWeight: 700, headTrack: -0.015 },
};

const spec = () => SPEC[styleId()];

/** Big poster titles (covers, end slides, giveaway headline). Glass keeps each template's own tracking. */
export function poster(a: Assets, glassTrack = 0.005): TextStyle {
  const s = spec();
  const upper = s.upper === "kit" ? Boolean(activeTheme()?.fonts.upper) : s.upper;
  return { weight: s.posterWeight, family: a.display, upper, track: styleId() === "glass" ? glassTrack : s.posterTrack };
}

/** Headings and questions in the display font. */
export function heading(a: Assets, glassWeight = 600, glassTrack = -0.02): TextStyle {
  const s = spec();
  return styleId() === "glass" ? { weight: glassWeight, family: a.display, track: glassTrack } : { weight: s.headWeight, family: a.display, track: s.headTrack };
}

/** Fill for poster text. Glass uses the accent gloss on dark; bold and playful the flat accent. */
export function headFill(ctx: CanvasRenderingContext2D, tone: Tone, y0: number, y1: number): string | CanvasGradient {
  if (tone === "light") return COLORS.dark;
  switch (styleId()) {
    case "glass":
      return gloss(ctx, y0, y1);
    case "bold":
    case "playful":
      return COLORS.accentMid;
    default:
      return COLORS.white;
  }
}

/* ───────── Backgrounds ───────── */

/**
 * Full-canvas background for a theme, then the style's decoration. `decor: false` leaves the
 * decoration out, for layouts that draw a photo over part of the background first and then call
 * `decorate` themselves.
 */
export function backdrop(ctx: CanvasRenderingContext2D, W: number, H: number, theme: Theme, photo: Photo | null, a: Assets, wash: number = scrim.wash, opts: { decor?: boolean } = {}) {
  if (styleId() === "glass") return background(ctx, W, H, theme, photo, a, wash);
  const img = media(a, photo);
  const onPhoto = theme === "photo" && Boolean(img && photo);
  if (onPhoto && img && photo) {
    // Same shading as glass: it's what keeps white text legible on any photo.
    cover(ctx, img, 0, 0, W, H, photo);
    ctx.fillStyle = shade(Math.max(wash, scrim.wash));
    ctx.fillRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, H * 0.45, 0, H);
    g.addColorStop(0, shade(0));
    g.addColorStop(1, shade(0.6));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = theme === "light" ? COLORS.page : COLORS.dark;
    ctx.fillRect(0, 0, W, H);
  }
  if (opts.decor !== false) decorate(ctx, W, H, toneOf(theme), onPhoto);
}

/**
 * The style's ornament, kept to the edges so it never sits behind text: a frame, an edge bar, a
 * grid, corner shapes. Also used on full-bleed photo slides and thumbnails.
 */
export function decorate(ctx: CanvasRenderingContext2D, W: number, H: number, tone: Tone, onPhoto: boolean) {
  const s = Math.min(W, H) / 1080;
  ctx.save();
  switch (styleId()) {
    case "editorial": {
      const m = 40 * s;
      ctx.strokeStyle = tone === "light" ? rgba(COLORS.dark, 0.3) : light(onPhoto ? 0.55 : 0.28);
      ctx.lineWidth = Math.max(1, 1.5 * s);
      ctx.strokeRect(m, m, W - m * 2, H - m * 2);
      break;
    }
    case "bold":
      ctx.fillStyle = decoOn(tone);
      ctx.fillRect(0, 0, 26 * s, H);
      break;
    case "tech": {
      if (!onPhoto) {
        const step = 72 * s;
        ctx.strokeStyle = tone === "light" ? rgba(COLORS.dark, 0.07) : light(0.06);
        ctx.lineWidth = Math.max(1, s);
        ctx.beginPath();
        for (let x = step; x < W; x += step) {
          ctx.moveTo(Math.round(x) + 0.5, 0);
          ctx.lineTo(Math.round(x) + 0.5, H);
        }
        for (let y = step; y < H; y += step) {
          ctx.moveTo(0, Math.round(y) + 0.5);
          ctx.lineTo(W, Math.round(y) + 0.5);
        }
        ctx.stroke();
      }
      // Crosshairs in the corners.
      const m = 40 * s;
      const c = 14 * s;
      ctx.strokeStyle = decoOn(tone);
      ctx.lineWidth = 2.5 * s;
      ctx.beginPath();
      for (const [x, y] of [
        [m, m],
        [W - m, m],
        [m, H - m],
        [W - m, H - m],
      ]) {
        ctx.moveTo(x - c, y);
        ctx.lineTo(x + c, y);
        ctx.moveTo(x, y - c);
        ctx.lineTo(x, y + c);
      }
      ctx.stroke();
      break;
    }
    case "playful": {
      // A big accent disc in the bottom-right corner and a ring top-left, mostly off canvas.
      ctx.fillStyle = decoOn(tone);
      ctx.beginPath();
      ctx.arc(W + 20 * s, H + 20 * s, 150 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = tone === "dark" && COLORS.secondary ? mix(COLORS.secondary, COLORS.white, 0.25) : COLORS.secondary;
      ctx.lineWidth = 16 * s;
      ctx.beginPath();
      ctx.arc(8 * s, 8 * s, 62 * s, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

/* ───────── Labels (eyebrows, chips) ───────── */

interface LabelLook {
  style: TextStyle;
  h: number;
  /** Space before the text (rule, dot, padding) and after it. */
  lead: number;
  tail: number;
}

function labelLook(a: Assets, size: number): LabelLook {
  switch (styleId()) {
    case "editorial":
      return { style: { weight: 600, family: a.sans, track: 0.2, upper: true }, h: size * 1.25, lead: size * 2.5, tail: 0 };
    case "minimal":
      return { style: { weight: 600, family: a.sans, track: 0.03 }, h: size * 1.3, lead: size * 1.15, tail: 0 };
    case "bold":
      return { style: { weight: 700, family: a.sans, track: 0.1, upper: true }, h: size * 2.3, lead: size * 0.9, tail: size * 0.9 };
    case "tech":
      return { style: { weight: 500, family: MONO, track: 0.06, upper: true }, h: size * 2.2, lead: size * 1.7, tail: size * 0.9 };
    case "playful":
      return { style: { weight: 700, family: a.sans, track: 0.01 }, h: size * 2.5, lead: size * 1.1, tail: size * 1.1 };
    default:
      return { style: { weight: 600, family: a.sans, track: 0.16, upper: true }, h: size * 2.6, lead: size * 1.1, tail: size * 1.1 };
  }
}

export function labelSize(ctx: CanvasRenderingContext2D, a: Assets, text: string, size: number) {
  const l = labelLook(a, size);
  return { w: l.lead + textWidth(ctx, text, l.style, size) + l.tail, h: l.h };
}

/**
 * A short label at x, y (top-left). `bd` is the canvas so far, for glass blur; glass draws an
 * outline instead when given a light tone and no backdrop (labels on a light panel).
 */
export function drawLabel(ctx: CanvasRenderingContext2D, a: Assets, text: string, x: number, y: number, size: number, tone: Tone, bd?: HTMLCanvasElement) {
  const l = labelLook(a, size);
  const { w, h } = labelSize(ctx, a, text, size);
  const ty = y + (h - size) / 2 + 1;
  const line = (fill: string) => drawLines(ctx, { lines: [text], size, lineHeight: 1, style: l.style }, x + l.lead, ty, fill);
  ctx.save();
  switch (styleId()) {
    case "editorial": {
      // Accent rule; the words stay white on dark so they hold up on photos too.
      ctx.fillStyle = accentOn(tone);
      ctx.fillRect(x, y + h / 2 - Math.max(1, size * 0.05), size * 1.8, Math.max(2, size * 0.1));
      line(tone === "dark" ? COLORS.white : COLORS.accentText);
      break;
    }
    case "minimal": {
      ctx.fillStyle = decoOn(tone);
      ctx.beginPath();
      ctx.arc(x + size * 0.3, y + h / 2, size * 0.3, 0, Math.PI * 2);
      ctx.fill();
      line(inkOn(tone));
      break;
    }
    case "bold": {
      // Accent block with dark text on dark backgrounds; dark block with accent text on light ones.
      ctx.fillStyle = tone === "dark" ? COLORS.accentMid : COLORS.dark;
      ctx.fillRect(x, y, w, h);
      line(tone === "dark" ? COLORS.dark : COLORS.accentMid);
      break;
    }
    case "tech": {
      ctx.fillStyle = tone === "dark" ? rgba(COLORS.dark, 0.6) : rgba(COLORS.page, 0.85);
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, rad(6));
      ctx.fill();
      ctx.strokeStyle = rgba(accentOn(tone), 0.75);
      ctx.lineWidth = Math.max(1.5, size * 0.07);
      ctx.stroke();
      ctx.fillStyle = accentOn(tone);
      const d = size * 0.42;
      ctx.fillRect(x + size * 0.75, y + (h - d) / 2, d, d);
      line(accentOn(tone));
      break;
    }
    case "playful": {
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(-0.045);
      ctx.translate(-(x + w / 2), -(y + h / 2));
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, h / 2);
      ctx.fillStyle = COLORS.accentMid;
      ctx.fill();
      ctx.lineWidth = Math.max(3, size * 0.16);
      ctx.strokeStyle = edgeOn(tone);
      ctx.stroke();
      line(COLORS.dark);
      break;
    }
    default: {
      if (tone === "light" && !bd) {
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, rad(h / 2));
        ctx.lineWidth = size * 0.1;
        ctx.strokeStyle = shade(0.55);
        ctx.stroke();
      } else glass(ctx, x, y, w, h, h / 2, tone, bd);
      line(inkOn(tone));
    }
  }
  ctx.restore();
}

/** A label as a block for `stack`, left-aligned at x or centred on the canvas. */
export function labelBlock(ctx: CanvasRenderingContext2D, a: Assets, text: string, o: { x: number; center: boolean; W: number; size: number; tone: Tone; bd?: HTMLCanvasElement }): Block | null {
  if (!text.trim()) return null;
  const { w, h } = labelSize(ctx, a, text, o.size);
  return { h, draw: (y) => drawLabel(ctx, a, text, o.center ? (o.W - w) / 2 : o.x, y, o.size, o.tone, o.bd) };
}

/* ───────── Cards and panels ───────── */

/** A panel that text sits on (question card, poll option, giveaway steps). */
export function card(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, tone: Tone, bd?: HTMLCanvasElement) {
  const s = ctx.canvas.width / 1080;
  ctx.save();
  switch (styleId()) {
    case "editorial":
      ctx.fillStyle = tone === "dark" ? shade(0.35) : rgba(COLORS.raised, 0.6);
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = tone === "dark" ? light(0.42) : rgba(COLORS.dark, 0.32);
      ctx.lineWidth = Math.max(1, 1.5 * s);
      ctx.strokeRect(x, y, w, h);
      break;
    case "minimal":
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, rad(r * 0.6));
      // On dark, darken first so text on a photo keeps its contrast, then lift it slightly.
      ctx.fillStyle = tone === "dark" ? shade(0.45) : COLORS.raised;
      ctx.fill();
      if (tone === "dark") {
        ctx.fillStyle = light(0.06);
        ctx.fill();
      }
      if (tone === "light") {
        ctx.strokeStyle = COLORS.rule;
        ctx.lineWidth = Math.max(1, 1.5 * s);
        ctx.stroke();
      }
      break;
    case "bold": {
      const o = 12 * s;
      ctx.fillStyle = decoOn(tone);
      ctx.fillRect(x + o, y + o, w, h);
      ctx.fillStyle = tone === "dark" ? COLORS.dark : COLORS.white;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = edgeOn(tone);
      ctx.lineWidth = 4 * s;
      ctx.strokeRect(x + 2 * s, y + 2 * s, w - 4 * s, h - 4 * s);
      break;
    }
    case "tech":
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, rad(10 * s));
      ctx.fillStyle = tone === "dark" ? rgba(COLORS.dark, 0.7) : rgba(COLORS.raised, 0.9);
      ctx.fill();
      ctx.strokeStyle = rgba(accentOn(tone), 0.45);
      ctx.lineWidth = Math.max(1, 1.5 * s);
      ctx.stroke();
      ticks(ctx, x, y, w, h, 20 * s, 3 * s, accentOn(tone));
      break;
    case "playful": {
      const o = 10 * s;
      const rr = rad(Math.min(r, h / 2));
      ctx.beginPath();
      ctx.roundRect(x + o, y + o, w, h, rr);
      ctx.fillStyle = tone === "dark" ? COLORS.accentMid : COLORS.dark;
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, rr);
      ctx.fillStyle = tone === "dark" ? mix(COLORS.dark, COLORS.white, 0.08) : COLORS.white;
      ctx.fill();
      ctx.lineWidth = 4 * s;
      ctx.strokeStyle = tone === "dark" ? light(0.85) : COLORS.dark;
      ctx.stroke();
      break;
    }
    default:
      glass(ctx, x, y, w, h, r, tone, bd);
  }
  ctx.restore();
}

/** L-shaped ticks on the four corners of a box. */
function ticks(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, len: number, lw: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = "square";
  ctx.beginPath();
  const o = lw / 2;
  for (const [cx, cy, dx, dy] of [
    [x + o, y + o, 1, 1],
    [x + w - o, y + o, -1, 1],
    [x + o, y + h - o, 1, -1],
    [x + w - o, y + h - o, -1, -1],
  ]) {
    ctx.moveTo(cx, cy + dy * len);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * len, cy);
  }
  ctx.stroke();
  ctx.restore();
}

/** An input-like field inside a card (the "ask" question box). */
export function field(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, tone: Tone) {
  ctx.save();
  ctx.beginPath();
  const st = styleId();
  ctx.roundRect(x, y, w, h, st === "glass" || st === "playful" ? h / 2 : rad(h / 2));
  ctx.fillStyle = tone === "light" ? shade(0.06) : light(0.12);
  ctx.fill();
  if (st === "editorial" || st === "bold" || st === "tech") {
    ctx.strokeStyle = tone === "light" ? rgba(COLORS.dark, 0.3) : light(0.35);
    ctx.lineWidth = Math.max(1, (st === "bold" ? 3 : 1.5) * (ctx.canvas.width / 1080));
    ctx.stroke();
  }
  ctx.restore();
}

/* ───────── Dividers and bullets ───────── */

/** The short accent mark under a heading. Minimal has none. */
export function divider(ctx: CanvasRenderingContext2D, o: { x: number; maxW: number; k: number; tone: Tone; center: boolean; W: number }): Block | null {
  const { k, tone } = o;
  const at = (w: number) => (o.center ? o.W / 2 - w / 2 : o.x);
  switch (styleId()) {
    case "minimal":
      return null;
    case "editorial":
      return {
        h: 2 * k,
        draw: (y) => {
          const w = o.center ? o.maxW * 0.4 : o.maxW;
          ctx.fillStyle = tone === "dark" ? light(0.4) : rgba(COLORS.dark, 0.35);
          ctx.fillRect(at(w), y, w, Math.max(1, 1.5 * k));
        },
      };
    case "bold":
      return {
        h: 16 * k,
        draw: (y) => {
          ctx.fillStyle = decoOn(tone);
          ctx.fillRect(at(132 * k), y, 132 * k, 16 * k);
        },
      };
    case "tech":
      return {
        h: 10 * k,
        draw: (y) => {
          const x = at(190 * k);
          ctx.fillStyle = decoOn(tone);
          ctx.fillRect(x, y + 4 * k, 170 * k, 2 * k);
          ctx.fillRect(x + 178 * k, y, 10 * k, 10 * k);
        },
      };
    case "playful":
      return {
        h: 20 * k,
        draw: (y) => {
          const w = 150 * k;
          const x0 = at(w);
          ctx.save();
          ctx.strokeStyle = decoOn(tone);
          ctx.lineWidth = 7 * k;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          const waves = 4;
          for (let i = 0; i <= 48; i++) {
            const t = i / 48;
            const px = x0 + t * w;
            const py = y + 10 * k + Math.sin(t * waves * Math.PI * 2) * 6 * k;
            if (i) ctx.lineTo(px, py);
            else ctx.moveTo(px, py);
          }
          ctx.stroke();
          ctx.restore();
        },
      };
    default:
      return {
        h: 6 * k,
        draw: (y) => {
          const w = 72 * k;
          const g = ctx.createLinearGradient(at(w), 0, at(w) + w, 0);
          g.addColorStop(0, COLORS.accent);
          g.addColorStop(1, COLORS.accentLine);
          ctx.save();
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.roundRect(at(w), y, w, 6 * k, rad(3 * k));
          ctx.fill();
          ctx.restore();
        },
      };
  }
}

/** Bullet marker for a list line whose text starts at x + 40k; y is the line's top, size the text size. */
export function bullet(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, tone: Tone) {
  const k = size / 34;
  const cy = y + size * 0.55;
  ctx.save();
  switch (styleId()) {
    case "editorial":
      ctx.fillStyle = accentOn(tone);
      ctx.fillRect(x, cy - k, 22 * k, 2.5 * k);
      break;
    case "minimal":
      ctx.fillStyle = decoOn(tone);
      ctx.beginPath();
      ctx.arc(x + 8 * k, cy, 5 * k, 0, Math.PI * 2);
      ctx.fill();
      break;
    case "bold":
      ctx.fillStyle = decoOn(tone);
      ctx.fillRect(x, cy - 7 * k, 14 * k, 14 * k);
      break;
    case "tech":
      ctx.strokeStyle = accentOn(tone);
      ctx.lineWidth = 3 * k;
      ctx.lineCap = "square";
      ctx.beginPath();
      ctx.moveTo(x + 2 * k, cy - 8 * k);
      ctx.lineTo(x + 12 * k, cy);
      ctx.lineTo(x + 2 * k, cy + 8 * k);
      ctx.stroke();
      break;
    case "playful":
      ctx.beginPath();
      ctx.arc(x + 10 * k, cy, 9 * k, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.accentMid;
      ctx.fill();
      ctx.lineWidth = 3 * k;
      ctx.strokeStyle = edgeOn(tone);
      ctx.stroke();
      break;
    default:
      ctx.beginPath();
      ctx.arc(x + 9 * k, cy, 8 * k, 0, Math.PI * 2);
      ctx.fillStyle = gloss(ctx, y, y + size);
      ctx.fill();
  }
  ctx.restore();
}

/* ───────── Number badges ───────── */

/** A round (or square) badge holding a step number, poll letter or "or". d is its diameter. */
export function badge(ctx: CanvasRenderingContext2D, a: Assets, cx: number, cy: number, d: number, text: string, size: number, tone: Tone, upper = false) {
  const s = ctx.canvas.width / 1080;
  const r = d / 2;
  const st = styleId();
  const label = st === "tech" && /^\d$/.test(text) ? `0${text}` : text;
  const type: TextStyle = { weight: st === "bold" || st === "playful" ? 800 : 700, family: st === "tech" ? MONO : a.display, upper };
  let color = COLORS.dark;
  ctx.save();
  const circle = () => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  };
  switch (st) {
    case "editorial":
      circle();
      ctx.fillStyle = tone === "dark" ? COLORS.dark : COLORS.page;
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, 2 * s);
      ctx.strokeStyle = accentOn(tone);
      ctx.stroke();
      color = inkOn(tone);
      type.weight = 500;
      break;
    case "minimal":
      circle();
      ctx.fillStyle = inkOn(tone);
      ctx.fill();
      color = tone === "dark" ? COLORS.dark : COLORS.white;
      break;
    case "bold":
      ctx.fillStyle = COLORS.accentMid;
      ctx.fillRect(cx - r, cy - r, d, d);
      break;
    case "tech":
      ctx.beginPath();
      ctx.roundRect(cx - r, cy - r, d, d, rad(6 * s));
      ctx.fillStyle = tone === "dark" ? COLORS.dark : COLORS.page;
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, 2 * s);
      ctx.strokeStyle = accentOn(tone);
      ctx.stroke();
      color = accentOn(tone);
      type.weight = 600;
      break;
    case "playful":
      ctx.beginPath();
      ctx.arc(cx + 4 * s, cy + 4 * s, r, 0, Math.PI * 2);
      ctx.fillStyle = edgeOn(tone);
      ctx.fill();
      circle();
      ctx.fillStyle = COLORS.accentMid;
      ctx.fill();
      ctx.lineWidth = 3.5 * s;
      ctx.strokeStyle = edgeOn(tone);
      ctx.stroke();
      break;
    default:
      circle();
      ctx.fillStyle = gloss(ctx, cy - r, cy + r);
      ctx.fill();
  }
  ctx.restore();
  const fs = st === "tech" && label.length > 1 ? size * 0.8 : size;
  drawLines(ctx, { lines: [label], size: fs, lineHeight: 1, style: type }, cx, cy - fs / 2 + 1, color, "center");
}

/* ───────── Buttons (calls to action, deadlines) ───────── */

interface ButtonLook {
  style: TextStyle;
  h: number;
  padX: number;
  arrow: number;
}

function buttonLook(a: Assets, size: number): ButtonLook {
  switch (styleId()) {
    case "editorial":
      return { style: { weight: 500, family: a.display }, h: size * 1.6, padX: 0, arrow: size * 1.4 };
    case "bold":
      return { style: { weight: 800, family: a.display, upper: true, track: 0.02 }, h: size * 2.6, padX: size * 1.1, arrow: 0 };
    case "tech":
      return { style: { weight: 600, family: MONO, upper: true, track: 0.04 }, h: size * 2.5, padX: size * 1, arrow: size * 1.5 };
    case "playful":
      return { style: { weight: 700, family: a.display }, h: size * 2.6, padX: size * 1.25, arrow: 0 };
    default:
      return { style: { weight: 600, family: a.display }, h: size * 2.6, padX: size * 1.2, arrow: 0 };
  }
}

export function buttonSize(ctx: CanvasRenderingContext2D, a: Assets, text: string, size: number) {
  const b = buttonLook(a, size);
  // Monospace caps run wide; tech buttons use a slightly smaller size.
  const ts = styleId() === "tech" ? size * 0.82 : size;
  return { w: textWidth(ctx, text, b.style, ts) + b.padX * 2 + b.arrow, h: b.h };
}

/** A call-to-action button with its top-left at x, y. */
export function drawButton(ctx: CanvasRenderingContext2D, a: Assets, text: string, x: number, y: number, size: number, tone: Tone) {
  const b = buttonLook(a, size);
  const { w, h } = buttonSize(ctx, a, text, size);
  const s = ctx.canvas.width / 1080;
  const st = styleId();
  const ts = st === "tech" ? size * 0.82 : size;
  const write = (color: string, tx = x + b.padX) => drawLines(ctx, { lines: [text], size: ts, lineHeight: 1, style: b.style }, tx, y + (h - ts) / 2 + 1, color);
  ctx.save();
  switch (st) {
    case "editorial": {
      write(inkOn(tone), x);
      arrow(ctx, x + w - b.arrow * 0.8, y + h / 2 - size * 0.12, b.arrow * 0.75, size / 32, inkOn(tone));
      ctx.fillStyle = accentOn(tone);
      ctx.fillRect(x, y + h - 3 * s, w, Math.max(2, 3 * s));
      break;
    }
    case "minimal":
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, rad(h / 2));
      ctx.fillStyle = inkOn(tone);
      ctx.fill();
      write(tone === "dark" ? COLORS.dark : COLORS.white);
      break;
    case "bold": {
      const o = 10 * s;
      ctx.fillStyle = edgeOn(tone);
      ctx.fillRect(x + o, y + o, w, h);
      ctx.fillStyle = COLORS.accentMid;
      ctx.fillRect(x, y, w, h);
      write(COLORS.dark);
      break;
    }
    case "tech":
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, rad(8 * s));
      ctx.fillStyle = COLORS.accentMid;
      ctx.fill();
      write(COLORS.dark);
      arrow(ctx, x + w - b.padX - b.arrow * 0.7, y + h / 2, b.arrow * 0.7, size / 32, COLORS.dark);
      break;
    case "playful": {
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(-0.03);
      ctx.translate(-(x + w / 2), -(y + h / 2));
      const o = 8 * s;
      ctx.beginPath();
      ctx.roundRect(x + o, y + o, w, h, h / 2);
      ctx.fillStyle = edgeOn(tone);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, h / 2);
      ctx.fillStyle = COLORS.accentMid;
      ctx.fill();
      ctx.lineWidth = 4 * s;
      ctx.strokeStyle = edgeOn(tone);
      ctx.stroke();
      write(COLORS.dark);
      break;
    }
    default:
      glossPill(ctx, x, y, w, h);
      write(COLORS.dark);
  }
  ctx.restore();
}

/** A right-pointing arrow starting at x, centred on y. */
function arrow(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, k: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.6 * k;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + len, y);
  ctx.moveTo(x + len - 8 * k, y - 8 * k);
  ctx.lineTo(x + len, y);
  ctx.lineTo(x + len - 8 * k, y + 8 * k);
  ctx.stroke();
  ctx.restore();
}

/* ───────── Photo frames ───────── */

/** A photo in a box (text-slide inset, this-or-that tiles). `inner` draws over the photo, clipped to it. */
export function photoFrame(ctx: CanvasRenderingContext2D, img: Drawable | undefined, p: Photo | null | undefined, x: number, y: number, w: number, h: number, k: number, tone: Tone, inner?: () => void) {
  const st = styleId();
  const r = st === "glass" ? 36 * k : st === "playful" ? rad(40 * k) : st === "minimal" ? rad(20 * k) : 0;
  const s = ctx.canvas.width / 1080;
  ctx.save();
  if (st === "glass") {
    ctx.shadowColor = shade(0.4);
    ctx.shadowBlur = 40 * k;
    ctx.shadowOffsetY = 14 * k;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = COLORS.muted;
    ctx.fill();
  } else if (st === "editorial") {
    ctx.strokeStyle = accentOn(tone);
    ctx.lineWidth = Math.max(1, 1.5 * s);
    ctx.strokeRect(x + 16 * k, y + 16 * k, w, h);
  } else if (st === "bold") {
    ctx.fillStyle = decoOn(tone);
    ctx.fillRect(x + 16 * k, y + 16 * k, w, h);
  } else if (st === "playful") {
    ctx.beginPath();
    ctx.roundRect(x + 12 * k, y + 12 * k, w, h, r);
    ctx.fillStyle = edgeOn(tone);
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.clip();
  if (img && p) cover(ctx, img, x, y, w, h, p);
  else emptySlot(ctx, x, y, w, h);
  inner?.();
  ctx.restore();

  ctx.save();
  if (st === "tech") {
    ctx.strokeStyle = rgba(accentOn(tone), 0.6);
    ctx.lineWidth = Math.max(1, 1.5 * s);
    ctx.strokeRect(x, y, w, h);
    ticks(ctx, x - 6 * k, y - 6 * k, w + 12 * k, h + 12 * k, 26 * k, 3 * s, accentOn(tone));
  } else if (st === "playful" || st === "bold") {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.lineWidth = (st === "bold" ? 4 : 5) * s;
    ctx.strokeStyle = edgeOn(tone);
    ctx.stroke();
  }
  ctx.restore();
}

/* ───────── Slide numbers ───────── */

/**
 * The carousel's slide number ("3 / 5") or the "Swipe" hint on the first slide, centred in the
 * strip kept free at the bottom.
 */
export function pager(ctx: CanvasRenderingContext2D, a: Assets, W: number, H: number, o: { swipe: boolean; index: number; count: number; tone: Tone }) {
  const k = W / 1080;
  const base = H - Math.round(Math.min(W, H) * 0.075) + 10 * k; // bottom of the strip
  const mid = base - 23 * k;
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const ink = inkOn(o.tone);
  const word = "Swipe";
  const st = styleId();

  if (st === "glass") {
    const label = o.swipe ? word : `${o.index + 1} / ${o.count}`;
    const style = { weight: 600, family: a.sans, track: 0.08 };
    const size = 22 * k;
    const h = 46 * k;
    const arr = o.swipe ? 34 * k : 0;
    const w = textWidth(ctx, label, style, size) + 44 * k + arr;
    const x = (W - w) / 2;
    const y = base - h;
    glass(ctx, x, y, w, h, h / 2, o.tone, snapshot(ctx));
    drawLines(ctx, { lines: [label], size, lineHeight: 1, style }, x + 22 * k, y + (h - size) / 2 + 1, ink);
    if (o.swipe) arrow(ctx, x + w - 44 * k, y + h / 2, 22 * k, k, ink);
    return;
  }

  if (st === "editorial" || st === "minimal") {
    const label = o.swipe ? word : st === "editorial" ? `${pad2(o.index + 1)} / ${pad2(o.count)}` : `${o.index + 1}/${o.count}`;
    const style: TextStyle = { weight: 500, family: a.sans, track: st === "editorial" ? 0.18 : 0.04, upper: st === "editorial" };
    const size = 21 * k;
    const arr = o.swipe ? 34 * k : 0;
    const tw = textWidth(ctx, label, style, size);
    const x = (W - tw - arr) / 2;
    drawLines(ctx, { lines: [label], size, lineHeight: 1, style }, x, mid - size / 2, ink);
    if (o.swipe) arrow(ctx, x + tw + 12 * k, mid, 22 * k, k, ink);
    if (st === "editorial") {
      ctx.save();
      ctx.fillStyle = o.tone === "dark" ? light(0.5) : rgba(COLORS.dark, 0.4);
      ctx.fillRect(x - 64 * k, mid, 44 * k, Math.max(1, 1.5 * k));
      ctx.fillRect(x + tw + arr + 20 * k, mid, 44 * k, Math.max(1, 1.5 * k));
      ctx.restore();
    }
    return;
  }

  if (st === "bold") {
    const label = o.swipe ? word : `${pad2(o.index + 1)}/${pad2(o.count)}`;
    const style: TextStyle = { weight: 800, family: a.sans, track: 0.08, upper: true };
    const size = 22 * k;
    const h = 46 * k;
    const arr = o.swipe ? 34 * k : 0;
    const w = textWidth(ctx, label, style, size) + 40 * k + arr;
    const x = (W - w) / 2;
    const y = base - h;
    ctx.save();
    ctx.fillStyle = o.tone === "dark" ? COLORS.accentMid : COLORS.dark;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
    const c = o.tone === "dark" ? COLORS.dark : COLORS.accentMid;
    drawLines(ctx, { lines: [label], size, lineHeight: 1, style }, x + 20 * k, y + (h - size) / 2 + 1, c);
    if (o.swipe) arrow(ctx, x + w - 42 * k, y + h / 2, 22 * k, k, c);
    return;
  }

  if (st === "tech") {
    const style: TextStyle = { weight: 500, family: MONO, track: 0.06, upper: true };
    const size = 19 * k;
    const label = o.swipe ? `${word} →` : `${pad2(o.index + 1)}/${pad2(o.count)}`;
    const tw = textWidth(ctx, label, style, size);
    const segs = o.swipe ? 0 : o.count;
    const segW = segs ? Math.min(36 * k, (W * 0.36) / segs) : 0;
    const barW = segs ? segs * segW : 0;
    const gap = segs ? 20 * k : 0;
    const x = (W - barW - gap - tw) / 2;
    ctx.save();
    for (let i = 0; i < segs; i++) {
      ctx.fillStyle = i === o.index ? accentOn(o.tone) : o.tone === "dark" ? light(0.25) : rgba(COLORS.dark, 0.2);
      ctx.fillRect(x + i * segW, mid - 3 * k, segW - 5 * k, 6 * k);
    }
    ctx.restore();
    drawLines(ctx, { lines: [label], size, lineHeight: 1, style }, x + barW + gap, mid - size / 2, ink);
    return;
  }

  // Playful: dots, or a sticker for the swipe hint.
  if (o.swipe || o.count > 12) {
    const label = o.swipe ? `${word} →` : `${o.index + 1} / ${o.count}`;
    const size = 22 * k;
    const { w, h } = labelSize(ctx, a, label, size);
    drawLabel(ctx, a, label, (W - w) / 2, base - h, size, o.tone);
    return;
  }
  const d = 14 * k;
  const gap = 14 * k;
  const total = o.count * d + (o.count - 1) * gap + 10 * k;
  let x = (W - total) / 2;
  ctx.save();
  for (let i = 0; i < o.count; i++) {
    const on = i === o.index;
    const r = on ? d / 2 + 5 * k : d / 2;
    ctx.beginPath();
    ctx.arc(x + r, mid, r, 0, Math.PI * 2);
    ctx.fillStyle = on ? COLORS.accentMid : o.tone === "dark" ? light(0.45) : rgba(COLORS.dark, 0.3);
    ctx.fill();
    if (on) {
      ctx.lineWidth = 3 * k;
      ctx.strokeStyle = edgeOn(o.tone);
      ctx.stroke();
    }
    x += r * 2 + gap;
  }
  ctx.restore();
}

/* ───────── Quote marks and seams ───────── */

/**
 * A big opening quote mark with its top-left at x, y; `size` is the glyph's font size. It is
 * decoration (accent colours, never measured as text). Returns the height it takes.
 */
export function quoteMark(ctx: CanvasRenderingContext2D, a: Assets, x: number, y: number, size: number, tone: Tone): number {
  const st = styleId();
  const s = ctx.canvas.width / 1080;
  const h = size * 0.42;
  ctx.save();
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  const glyph = (fill: string | CanvasGradient, family = a.display, weight = 700) => {
    ctx.font = `${weight} ${Math.round(size)}px ${family}`;
    ctx.fillStyle = fill;
    // Quote glyphs sit high in the em box; pull them up so the block starts where the mark starts.
    ctx.fillText("“", x - size * 0.04, y - size * 0.12);
  };
  switch (st) {
    case "glass":
      glyph(gloss(ctx, y, y + h));
      break;
    case "editorial":
      glyph(accentOn(tone), a.display, 400);
      break;
    case "minimal":
      glyph(decoOn(tone), a.display, 600);
      break;
    case "bold": {
      // A solid accent block holding a dark mark.
      const b = h * 1.25;
      ctx.fillStyle = COLORS.accentMid;
      ctx.fillRect(x, y, b, b);
      ctx.font = `800 ${Math.round(size * 0.8)}px ${a.display}`;
      ctx.fillStyle = COLORS.dark;
      ctx.fillText("“", x + b * 0.16, y + b * 0.02);
      ctx.restore();
      return b;
    }
    case "tech": {
      // A code comment mark.
      const fs = size * 0.4;
      ctx.font = `600 ${Math.round(fs)}px ${MONO}`;
      ctx.fillStyle = accentOn(tone);
      ctx.fillText("//", x, y);
      ctx.restore();
      return fs * 0.8;
    }
    case "playful": {
      ctx.font = `800 ${Math.round(size)}px ${a.display}`;
      ctx.lineWidth = 5 * s;
      ctx.strokeStyle = edgeOn(tone);
      ctx.lineJoin = "round";
      ctx.strokeText("“", x - size * 0.04, y - size * 0.12);
      ctx.fillStyle = COLORS.accentMid;
      ctx.fillText("“", x - size * 0.04, y - size * 0.12);
      break;
    }
  }
  ctx.restore();
  return h;
}

/** A horizontal seam where a photo meets the text area. Nothing in glass and minimal. Returns its height. */
export function seam(ctx: CanvasRenderingContext2D, y: number, W: number, tone: Tone): number {
  const s = ctx.canvas.width / 1080;
  const st = styleId();
  const h = st === "bold" ? 16 * s : st === "playful" ? 8 * s : st === "tech" ? 3 * s : st === "editorial" ? 1.5 * s : 0;
  if (!h) return 0;
  ctx.save();
  ctx.fillStyle = st === "editorial" ? (tone === "dark" ? light(0.5) : rgba(COLORS.dark, 0.4)) : decoOn(tone);
  ctx.fillRect(0, y, W, h);
  if (st === "tech") {
    ctx.fillRect(W * 0.08, y - 5 * s, 10 * s, 13 * s);
  }
  ctx.restore();
  return h;
}

/**
 * The one highlighted row in a set (the recommended plan): the style's card shape filled with the
 * accent. Text on it is always `COLORS.dark`.
 */
export function highlightCard(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, tone: Tone) {
  const s = ctx.canvas.width / 1080;
  const st = styleId();
  ctx.save();
  switch (st) {
    case "glass":
      glossPill(ctx, x, y, w, h);
      break;
    case "editorial":
    case "minimal":
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, st === "minimal" ? rad(r * 0.6) : 0);
      ctx.fillStyle = COLORS.accentMid;
      ctx.fill();
      break;
    case "bold": {
      const o = 12 * s;
      ctx.fillStyle = edgeOn(tone);
      ctx.fillRect(x + o, y + o, w, h);
      ctx.fillStyle = COLORS.accentMid;
      ctx.fillRect(x, y, w, h);
      break;
    }
    case "tech":
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, rad(10 * s));
      ctx.fillStyle = COLORS.accentMid;
      ctx.fill();
      ticks(ctx, x - 6 * s, y - 6 * s, w + 12 * s, h + 12 * s, 20 * s, 3 * s, accentOn(tone));
      break;
    case "playful": {
      const o = 10 * s;
      const rr = rad(Math.min(r, h / 2));
      ctx.beginPath();
      ctx.roundRect(x + o, y + o, w, h, rr);
      ctx.fillStyle = edgeOn(tone);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, rr);
      ctx.fillStyle = COLORS.accentMid;
      ctx.fill();
      ctx.lineWidth = 4 * s;
      ctx.strokeStyle = edgeOn(tone);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

/** Whether a patch of the canvas so far reads as dark or light (for furniture drawn over custom layouts). */
export function toneAt(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): Tone {
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const cw = Math.max(1, Math.min(Math.round(w), ctx.canvas.width - x0));
  const ch = Math.max(1, Math.min(Math.round(h), ctx.canvas.height - y0));
  const data = ctx.getImageData(x0, y0, cw, ch).data;
  let sum = 0;
  let n = 0;
  for (let i = 0; i < data.length; i += 16) {
    sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    n++;
  }
  return sum / Math.max(1, n) / 255 > 0.55 ? "light" : "dark";
}
