import { z } from "zod";
import { contrast, lum } from "@/lib/color";
import {
  COLORS,
  cover,
  drawLines,
  emblem,
  emptySlot,
  font,
  light,
  logoWidth,
  measureLines,
  media,
  rad,
  shade,
  snapshot,
  tracking,
  type Assets,
  type Lines,
  type Photo,
  type TextStyle,
  type Theme,
} from "./draw";
import { safeBand, type Format } from "./formats";
import { backdrop as paint, badge, card, drawButton, buttonSize, drawLabel, heading, labelSize, photoFrame, poster, styleId, type Tone } from "./style";

/**
 * Custom layouts: layouts as data. When a brand uploads a design it likes (the Inspiration page),
 * Claude describes that design's layout as a spec: blocks on the canvas (title here, photo there,
 * an accent bar along the bottom). `renderCustom` draws any spec with the same primitives as the
 * built-in templates, so the brand's colours, fonts, logo and design style still apply, and keeps
 * it legible: text is fitted to its box and kept in the safe area, and text that would sit on a
 * clashing colour or a photo gets a panel or shading behind it.
 *
 * A spec is plain data, never code, so a model-written layout can't run anything. The schema is
 * sent to the model: small, no regex (see CLAUDE.md).
 */

export const BLOCK_ROLES = ["eyebrow", "title", "subtitle", "body", "list", "cta", "handle", "photo", "shape", "rule", "logo"] as const;
export type BlockRole = (typeof BLOCK_ROLES)[number];

export const BlockSchema = z.object({
  role: z
    .enum(BLOCK_ROLES)
    .describe(
      "eyebrow: a short label. title: the main headline (or a huge figure). subtitle: one supporting line. body: a paragraph. list: rows, one per line of text. cta: a button. handle: the social handle. " +
        "photo: a photo (photo 1, 2 or 3). shape: a solid decorative block. rule: a line. logo: the brand logo.",
    ),
  x: z.number().describe("Left edge, percent of the canvas width (0–100)."),
  y: z.number().describe("Top edge, percent of the canvas height (0–100)."),
  w: z.number().describe("Width, percent of the canvas width."),
  h: z.number().describe("Height, percent of the canvas height."),
  align: z.enum(["left", "center", "right"]).describe("Text alignment inside the box."),
  valign: z.enum(["top", "middle", "bottom"]).describe("Vertical placement of the text inside the box."),
  size: z.enum(["xs", "s", "m", "l", "xl", "xxl"]).describe("Text size: xs fine print, s labels, m body, l headings, xl big titles, xxl a giant title or figure. Ignored for photos, shapes, rules."),
  emphasis: z.enum(["normal", "accent"]).describe("accent: text in the brand accent colour (if legible there), or a shape/rule in the accent."),
  fill: z.enum(["none", "accent", "dark", "light", "secondary"]).describe("Shapes: their colour. Other blocks: none."),
  shape: z.enum(["rect", "rounded", "circle"]).describe("Shapes and photos: the outline."),
  photo: z.number().int().describe("Photo blocks: which photo, 1, 2 or 3. 0 for other blocks."),
  rotate: z.number().describe("Degrees, -12 to 12. Only for photos and shapes (e.g. a tilted collage); 0 otherwise."),
  caps: z.boolean().describe("Text set in capitals."),
});

export const LayoutSpecSchema = z.object({
  name: z.string().describe("2–4 words naming the layout, e.g. 'Tilted photo trio', 'Big type, bottom bar'."),
  orientation: z.enum(["portrait", "square", "landscape"]).describe("The reference's shape."),
  background: z.enum(["dark", "light", "photo"]).describe("dark or light solid background, or photo 1 full-bleed behind everything."),
  blocks: z.array(BlockSchema).describe("3–14 blocks, drawn in order: put photos and shapes before the text that sits on them."),
});

export type Block = z.infer<typeof BlockSchema>;
export type LayoutSpec = z.infer<typeof LayoutSpecSchema>;

/** A spec saved to a brand (files/layouts/index.json) and copied into the designs that use it. */
export interface CustomLayout {
  id: string;
  name: string;
  spec: LayoutSpec;
  /** The inspiration item it came from. */
  from?: string;
  createdAt: string;
}

/** The words and photos a custom layout fills its blocks with. */
export interface CustomContent {
  eyebrow: string;
  title: string;
  body: string;
  cta: string;
  handle: string;
  photos: (Photo | null)[];
}

/** How many photos a spec uses (the highest photo number among its photo blocks, plus a photo background). */
export function photoCount(spec: LayoutSpec): number {
  const n = Math.max(0, ...spec.blocks.filter((b) => b.role === "photo").map((b) => Math.min(3, Math.max(1, b.photo || 1))));
  return Math.max(n, spec.background === "photo" ? 1 : 0);
}

/** Text size in k units (k = 1 on a 1080-wide post). */
const SIZE = { xs: 22, s: 30, m: 40, l: 62, xl: 100, xxl: 170 } as const;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type Surface = { kind: "photo" } | { kind: "colour"; hex: string };

/** Largest size between max and min at which the text fits the box (width and height). */
function fitBox(ctx: CanvasRenderingContext2D, text: string, st: TextStyle, max: number, min: number, w: number, h: number, lh: number): Lines & { overflow: boolean } {
  let size = max;
  for (;;) {
    const m = measureLines(ctx, text, st, size, w, lh);
    const height = m.lines.length ? size * (1 + (m.lines.length - 1) * lh) : 0;
    const wide = m.lines.some((l) => {
      ctx.font = font(st.weight, size, st.family);
      tracking(ctx, (st.track ?? 0) * size);
      const tw = ctx.measureText(st.upper ? l.toUpperCase() : l).width;
      tracking(ctx, 0);
      return tw > w + 1;
    });
    if ((height <= h && !wide) || size <= min) return { ...m, overflow: height > h || wide };
    size = Math.max(min, size - Math.max(1, size * 0.05));
  }
}

/**
 * Draws a custom layout. `theme` is the background (normally the spec's own). Returns warnings,
 * like every template.
 */
export function renderCustom(ctx: CanvasRenderingContext2D, f: Format, spec: LayoutSpec, c: CustomContent, a: Assets, theme: Theme = spec.background): string[] {
  const { w: W, h: H } = f;
  const warnings: string[] = [];
  const k = Math.min(W, H) / 1080;
  const band = safeBand(f);
  const margin = Math.round(Math.min(W, H) * 0.06);
  const photoAt = (n: number) => c.photos[clamp(Math.round(n || 1), 1, 3) - 1] ?? null;

  const bgPhoto = theme === "photo" ? photoAt(1) : null;
  if (theme === "photo" && !bgPhoto) warnings.push("Add photo 1 for the background.");
  paint(ctx, W, H, theme, bgPhoto, a, 0.62);
  const base: Surface = theme === "photo" && bgPhoto ? { kind: "photo" } : { kind: "colour", hex: theme === "light" ? COLORS.page : COLORS.dark };

  // Boxes in pixels, with what's drawn under each point remembered for text colour choices.
  const box = (b: Block) => ({ x: (clamp(b.x, -10, 110) / 100) * W, y: (clamp(b.y, -10, 110) / 100) * H, w: (clamp(b.w, 1, 120) / 100) * W, h: (clamp(b.h, 1, 120) / 100) * H });
  const painted: { r: ReturnType<typeof box>; s: Surface }[] = [];
  const surfaceAt = (x: number, y: number): Surface => {
    for (let i = painted.length - 1; i >= 0; i--) {
      const { r, s } = painted[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return s;
    }
    return base;
  };
  const fillHex = (fill: Block["fill"], tone: Tone) =>
    fill === "accent" ? (tone === "dark" ? COLORS.accentMid : COLORS.accent) : fill === "dark" ? COLORS.dark : fill === "light" ? COLORS.page : fill === "secondary" ? COLORS.secondary : null;
  const baseTone: Tone = theme === "light" ? "light" : "dark";

  const order = (b: Block) => (b.role === "shape" ? 0 : b.role === "photo" ? 1 : b.role === "rule" ? 2 : 3);
  const blocks = [...spec.blocks].slice(0, 16).sort((p, q) => order(p) - order(q));

  // 1. Shapes, photos and rules (decoration: no contrast rules apply to them).
  for (const b of blocks) {
    if (order(b) > 2) continue;
    const r = box(b);
    const rot = (clamp(b.rotate || 0, -12, 12) * Math.PI) / 180;
    ctx.save();
    if (rot) {
      ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
      ctx.rotate(rot);
      ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2));
    }
    if (b.role === "shape") {
      const hex = fillHex(b.fill === "none" ? "accent" : b.fill, baseTone);
      if (hex) {
        ctx.fillStyle = hex;
        ctx.beginPath();
        if (b.shape === "circle") ctx.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2);
        else ctx.roundRect(r.x, r.y, r.w, r.h, b.shape === "rounded" ? rad(Math.min(r.w, r.h) * 0.12) : 0);
        ctx.fill();
        painted.push({ r, s: { kind: "colour", hex } });
      }
    } else if (b.role === "photo") {
      const n = clamp(Math.round(b.photo || 1), 1, 3);
      const p = photoAt(n);
      const img = p ? media(a, p) : undefined;
      if (b.shape === "circle") {
        ctx.beginPath();
        ctx.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2);
        ctx.clip();
        if (img && p) cover(ctx, img, r.x, r.y, r.w, r.h, p);
        else emptySlot(ctx, r.x, r.y, r.w, r.h);
      } else photoFrame(ctx, img, p, r.x, r.y, r.w, r.h, k, baseTone);
      if (!p) warnings.push(`Add photo ${n}.`);
      painted.push({ r, s: { kind: "photo" } });
    } else if (b.role === "rule") {
      const st = styleId();
      const t = Math.max(2 * k, Math.min(r.h, st === "bold" ? 14 * k : st === "editorial" ? 1.5 * k : 5 * k));
      ctx.fillStyle = b.emphasis === "accent" || b.fill === "accent" ? (baseTone === "dark" ? COLORS.accentMid : COLORS.accent) : baseTone === "dark" ? light(0.45) : shade(0.35);
      ctx.fillRect(r.x, r.y + (r.h - t) / 2, r.w, t);
    }
    ctx.restore();
  }
  const bd = snapshot(ctx);

  // 2. Text, buttons and the logo, kept inside the safe area. If the text column runs past it,
  // the whole column is squeezed proportionally (so blocks keep their order and never collide)
  // rather than each block being pushed in on its own.
  const texts = blocks.filter((b) => order(b) === 3).map(box);
  const top = Math.min(...texts.map((r) => r.y));
  const bottom = Math.max(...texts.map((r) => r.y + r.h));
  const fitTop = Math.max(top, band.top);
  const scaleY = texts.length && (top < band.top || bottom > band.bottom) ? Math.max(0.3, (Math.min(bottom, band.bottom) - fitTop) / Math.max(1, bottom - top)) : 1;
  const squeeze = (r: ReturnType<typeof box>) => (scaleY === 1 ? r : { ...r, y: fitTop + (r.y - top) * scaleY, h: r.h * scaleY });

  for (const b of blocks) {
    if (order(b) < 3) continue;
    const raw = squeeze(box(b));
    const x0 = clamp(raw.x, margin, W - margin - 40 * k);
    const y0 = clamp(raw.y, band.top, band.bottom - 30 * k);
    const r = { x: x0, y: y0, w: Math.max(40 * k, Math.min(raw.x + raw.w, W - margin) - x0), h: Math.max(24 * k, Math.min(raw.y + raw.h, band.bottom) - y0) };
    const under = surfaceAt(r.x + r.w / 2, r.y + r.h / 2);
    const bgHex = under.kind === "colour" ? under.hex : COLORS.dark;
    const tone: Tone = under.kind === "photo" || lum(bgHex) < 0.36 ? "dark" : "light";
    const ax = b.align === "center" ? r.x + r.w / 2 : b.align === "right" ? r.x + r.w : r.x;
    const talign: CanvasTextAlign = b.align === "center" ? "center" : b.align === "right" ? "right" : "left";
    const placeV = (h: number) => (b.valign === "middle" ? r.y + (r.h - h) / 2 : b.valign === "bottom" ? r.y + r.h - h : r.y);

    /** Colour for text of `size` on this block's surface; adds a panel or shade when nothing is legible. */
    const ink = (size: number, h: number, w: number, lx: number): string => {
      const need = size >= 40 * k ? 3 : 4.5;
      if (under.kind === "photo") {
        if (base.kind !== "photo" || painted.some((p) => p.s.kind === "photo")) {
          // Text on a photo block: shade behind the words.
          ctx.save();
          ctx.fillStyle = shade(0.62);
          ctx.beginPath();
          ctx.roundRect(lx - 18 * k, placeV(h) - 14 * k, w + 36 * k, h + 28 * k, rad(14 * k));
          ctx.fill();
          ctx.restore();
        }
        return b.emphasis === "accent" ? COLORS.accentMid : COLORS.white;
      }
      const options = [b.emphasis === "accent" ? (tone === "dark" ? COLORS.accentMid : COLORS.accentText) : null, COLORS.white, COLORS.dark].filter((o): o is string => Boolean(o));
      const ok = options.find((o) => contrast(o, bgHex) >= need);
      if (ok) return ok;
      card(ctx, lx - 22 * k, placeV(h) - 18 * k, w + 44 * k, h + 36 * k, 24 * k, lum(bgHex) < 0.36 ? "dark" : "light", bd);
      return lum(bgHex) < 0.36 ? COLORS.white : COLORS.dark;
    };

    const textOf = { eyebrow: c.eyebrow, title: c.title, subtitle: c.body.split("\n")[0] ?? "", body: c.body, list: c.body, cta: c.cta, handle: c.handle } as Record<string, string>;
    const text = (textOf[b.role] ?? "").replace(/^[-•*]\s+/gm, (m) => (b.role === "body" ? "• " : m)).trim();
    if (b.role === "logo") {
      const size = Math.min(r.h, 140 * k);
      const lw = logoWidth(a, size);
      emblem(ctx, a, tone, b.align === "center" ? r.x + (r.w - lw) / 2 : b.align === "right" ? r.x + r.w - lw : r.x, placeV(size), size);
      continue;
    }
    if (!text) continue;
    const size = SIZE[b.size] * k;

    // Labels use the style's label on the photo or the plain backgrounds; on a coloured shape they're plain text.
    if (b.role === "eyebrow" && (under.kind === "photo" || under.hex === COLORS.page || under.hex === COLORS.dark)) {
      const s = labelSize(ctx, a, text, Math.min(size, 26 * k));
      drawLabel(ctx, a, text, b.align === "center" ? r.x + (r.w - s.w) / 2 : b.align === "right" ? r.x + r.w - s.w : r.x, placeV(s.h), Math.min(size, 26 * k), tone, bd);
      continue;
    }
    if (b.role === "cta") {
      const s = buttonSize(ctx, a, text, Math.min(size, 34 * k));
      drawButton(ctx, a, text, b.align === "center" ? r.x + (r.w - s.w) / 2 : b.align === "right" ? r.x + r.w - s.w : r.x, placeV(s.h), Math.min(size, 34 * k), tone);
      continue;
    }
    if (b.role === "list") {
      const rows = text.split("\n").map((l) => l.trim().replace(/^[-•*]\s+/, "")).filter(Boolean).slice(0, 6);
      const gap = 12 * k;
      const rowH = Math.min(110 * k, (r.h - gap * (rows.length - 1)) / Math.max(1, rows.length));
      const bdD = Math.min(48 * k, rowH * 0.6);
      rows.forEach((t, i) => {
        const ry = r.y + i * (rowH + gap);
        card(ctx, r.x, ry, r.w, rowH, Math.min(rowH / 2, 36 * k), tone, bd);
        badge(ctx, a, r.x + 16 * k + bdD / 2, ry + rowH / 2, bdD, String(i + 1), bdD * 0.5, tone);
        const m = fitBox(ctx, t, { weight: 500, family: a.sans }, Math.min(size, 32 * k), 20 * k, r.w - bdD - 52 * k, rowH - 16 * k, 1.25);
        if (m.overflow) warnings.push("A list row is cut off. Shorten it.");
        const th = m.size * (1 + (m.lines.length - 1) * 1.25);
        drawLines(ctx, m, r.x + 16 * k + bdD + 20 * k, ry + (rowH - th) / 2, tone === "dark" ? COLORS.white : COLORS.dark);
      });
      if (rows.length * (rowH + gap) - gap > r.h + 2) warnings.push("The list doesn't fit. Use fewer lines.");
      continue;
    }

    const big = b.role === "title" && (b.size === "xl" || b.size === "xxl" || b.size === "l");
    const st: TextStyle =
      b.role === "title" ? { ...(big ? poster(a, -0.01) : heading(a)), ...(b.caps ? { upper: true } : {}) }
      : b.role === "subtitle" ? { ...heading(a, 500, 0), weight: 500, upper: b.caps }
      : { weight: b.role === "eyebrow" ? 600 : b.role === "handle" ? 500 : 400, family: a.sans, track: b.caps || b.role === "eyebrow" ? 0.14 : 0, upper: b.caps || b.role === "eyebrow" };
    const lh = b.role === "title" ? (st.upper ? 0.95 : 1.04) : b.role === "body" ? 1.4 : 1.2;
    const m = fitBox(ctx, text, st, size, Math.max(18 * k, size * 0.42), r.w, r.h, lh);
    if (m.overflow) warnings.push(`The ${b.role} doesn't fit its space. Shorten it.`);
    const h = m.size * (1 + (m.lines.length - 1) * lh);
    ctx.font = font(st.weight, m.size, st.family);
    const tw = Math.max(...m.lines.map((l) => ctx.measureText(st.upper ? l.toUpperCase() : l).width), 0);
    const lx = talign === "center" ? ax - tw / 2 : talign === "right" ? ax - tw : ax;
    const colour = ink(m.size, h, tw, lx);
    drawLines(ctx, m, ax, placeV(h), colour, talign);
  }

  return [...new Set(warnings)];
}
