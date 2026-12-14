import {
  COLORS,
  cover,
  drawLines,
  emblem,
  emptySlot,
  fit,
  ink,
  measureLines,
  media,
  shade,
  SCRIM,
  onLight,
  placeY,
  bandWarning,
  resolveLayout,
  resolveLogo,
  placeLogo,
  logoWidth,
  withFont,
  snapshot,
  stack,
  type Assets,
  type Block,
  type Photo,
  type TextLayout,
  type LogoLayout,
  type Theme,
} from "../draw";
import { safeBand, type Format } from "../formats";
import { renderCustom, type CustomLayout } from "../custom";
import { currentScope } from "../scope";
import { backdrop as paint, badge, bullet, buttonSize, card, decorate, divider, drawButton, headFill, heading, highlightCard, labelBlock, photoFrame, poster, quoteMark, seam, toneOf } from "../style";

/* ───────── Text slide: a tip, a step, a list ───────── */

/**
 * Layouts for a text slide. All use the same words (label, headline, text), so switching layout
 * never loses anything:
 *  standard  label, headline, rule, text (and an optional photo above)
 *  number    the label's number set huge ("Tip 03" → 03), then headline and text
 *  quote     a big quote mark, the headline as the quote, the text as the attribution
 *  stat      the headline as one huge figure (72%), the text explains it
 *  split     the photo fills the top of the slide, the text sits below
 *  checklist each line of text becomes a numbered row
 *  plans     each line becomes Plan A, B, C; the last one is highlighted
 *  custom    a layout made from a design the brand liked (`custom`, lib/studio/custom.ts)
 */
export type TextVariant = "standard" | "number" | "quote" | "stat" | "split" | "checklist" | "plans" | "custom";

/** `trend`: shown as a "Trending" tag in the picker (see the creative-director skill's trends bank). */
export const TEXT_VARIANTS: { value: TextVariant; label: string; hint: string; trend?: boolean }[] = [
  { value: "standard", label: "Standard", hint: "Label, headline and text" },
  { value: "number", label: "Big number", hint: "The label's number set huge, e.g. Tip 03" },
  { value: "quote", label: "Quote", hint: "The headline is the quote; the text is who said it" },
  { value: "stat", label: "Stat", hint: "The headline is one short figure, e.g. 72%", trend: true },
  { value: "split", label: "Photo split", hint: "Photo across the top, text below" },
  { value: "checklist", label: "Checklist", hint: "Each line of text becomes a numbered row" },
  { value: "plans", label: "Plan A / B / C", hint: "Each line is a plan; the last one is the pick", trend: true },
];

/** "Plan B: do this", "B) do this" → "do this" (the layout adds its own letters). */
export const stripPlanLetter = (line: string) => line.replace(/^(plan\s+)?[a-d]\s*[).:–—-]\s*/i, "");

export interface TextDraft {
  theme: Theme;
  photo: Photo | null; // background when the theme is "photo"
  inset: Photo | null; // optional rounded photo above the text
  eyebrow: string;
  heading: string;
  body: string; // lines starting with "- " become bullets
  /** Layout; unset means "standard". */
  variant?: TextVariant;
  /** The layout itself when `variant` is "custom" (copied in, so the slide never depends on the library). */
  custom?: CustomLayout;
  /** Photos 2 and 3 for custom layouts that use several (photo 1 is `inset`, else the background). */
  photos?: (Photo | null)[];
  /** Button text, for custom layouts with a button. */
  cta?: string;
  textLayout?: TextLayout;
  /** Text slides have no logo unless it's switched on here. */
  logo?: LogoLayout;
}

export const textDefaults: TextDraft = {
  theme: "dark",
  photo: null,
  inset: null,
  eyebrow: "Tip 01",
  heading: "Write the tip as a short headline",
  body: "Explain it in a sentence or two.\n- Or use bullet points\n- One idea per line",
};

const BULLET = /^[-•*]\s+/;

/** "Tip 03" → { numeral: "03", rest: "Tip" }. */
export function splitNumber(label: string): { numeral: string | null; rest: string } {
  const m = label.match(/\d+/);
  if (!m) return { numeral: null, rest: label.trim() };
  const rest = label.replace(m[0], " ").replace(/\s+/g, " ").replace(/^[\s#№·:–—-]+|[\s#№·:–—-]+$/g, "");
  return { numeral: m[0].padStart(2, "0"), rest };
}

export function renderText(ctx: CanvasRenderingContext2D, f: Format, d: TextDraft, a: Assets): string[] {
  if (d.variant === "custom" && d.custom) {
    a = withFont(a, d.textLayout?.font);
    const content = { eyebrow: d.eyebrow, title: d.heading, body: d.body, cta: d.cta ?? "", handle: currentScope().handle, photos: [d.inset ?? d.photo, ...(d.photos ?? [])] };
    return renderCustom(ctx, f, d.custom.spec, content, a);
  }
  const { w: W, h: H } = f;
  const variant = d.variant === "custom" ? "standard" : (d.variant ?? "standard");
  const L = resolveLayout(d.textLayout, { position: variant === "split" ? "top" : "middle" });
  a = withFont(a, d.textLayout?.font);
  const k0 = W / 1080;
  const k = k0 * L.size; // text and its spacing
  const pad = 84 * k0;
  const center = L.align === "center";
  const tx = center ? W / 2 : pad; // text anchor
  const talign = center ? "center" : "left";
  let band = safeBand(f);
  const warnings: string[] = [];
  const tone = toneOf(d.theme);
  const maxW = W - pad * 2;

  if (variant === "split") {
    // Photo across the top (the slide's photo, else its background photo); text on the colour below.
    const pic = d.inset ?? (d.theme === "photo" ? d.photo : null);
    const photoH = Math.round(H * (H > W ? 0.46 : 0.42));
    paint(ctx, W, H, d.theme === "photo" ? "dark" : d.theme, null, a, 0.68, { decor: false });
    const img = pic ? media(a, pic) : undefined;
    if (img && pic) cover(ctx, img, 0, 0, W, photoH, pic);
    else {
      emptySlot(ctx, 0, 0, W, photoH);
      warnings.push("Add a photo for the photo split layout.");
    }
    decorate(ctx, W, H, tone, false);
    const sh = seam(ctx, photoH, W, tone);
    band = { top: photoH + sh + 56 * k0, bottom: band.bottom };
  } else paint(ctx, W, H, d.theme, d.photo, a, 0.68);
  const backdrop = snapshot(ctx);

  const showInset = variant === "standard" && d.inset;
  const insetImg = showInset && d.inset ? media(a, d.inset) : undefined;
  const insetH = showInset ? Math.round((band.bottom - band.top) * (H > W ? 0.4 : 0.34)) : 0;

  const num = variant === "number" ? splitNumber(d.eyebrow) : null;
  if (num && !num.numeral) warnings.push("Put a number in the label (e.g. Tip 03) to show it big.");
  const chip = labelBlock(ctx, a, num ? num.rest : d.eyebrow, { x: pad, center, W, size: 20 * k * L.chip, tone, bd: backdrop });

  const headSt = heading(a);
  const headMax = { standard: d.inset ? 60 : 72, number: 64, quote: 72, stat: 72, split: 56, checklist: 60, plans: 60 }[variant];
  // The big mark opens the quote, so the words go without quotation marks.
  const headText = variant === "quote" ? d.heading.trim().replace(/^["“]+|["”]+$/g, "") : d.heading;
  const head = fit(ctx, headText || " ", { ...headSt, max: headMax * k, min: (variant === "quote" ? 36 : 40) * k, maxW, maxLines: variant === "quote" ? 6 : 3 });
  const headL = { lines: head.lines, size: head.size, lineHeight: 1.08, style: headSt };
  if (head.overflow) warnings.push(variant === "quote" ? "Quote is too long. Shorten it." : "Headline is too long. Shorten it.");
  const headBlock: Block = { h: headL.size * (1 + (headL.lines.length - 1) * 1.08), draw: (y) => drawLines(ctx, headL, tx, y, ink(d.theme), talign) };

  // Body: paragraphs and bullets
  const bodySize = 34 * k;
  const items = d.body
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      // Centred text can't hang bullets, so they become an inline "•".
      const bullet = !center && BULLET.test(l);
      const text = center ? l.replace(BULLET, "• ") : l.replace(BULLET, "");
      const m = measureLines(ctx, text, { weight: 400, family: a.sans }, bodySize, bullet ? maxW - 40 * k : maxW, 1.42);
      return { bullet, m, h: m.size * (1 + (m.lines.length - 1) * 1.42) };
    });
  const bodyH = items.reduce((t, i) => t + i.h, 0) + Math.max(0, items.length - 1) * 18 * k;
  const body: Block | null = items.length
    ? {
        h: bodyH,
        draw: (y) => {
          let cy = y;
          for (const it of items) {
            if (it.bullet) bullet(ctx, pad, cy, bodySize, tone);
            drawLines(ctx, it.m, it.bullet ? pad + 40 * k : tx, cy, ink(d.theme, 0.86), talign);
            cy += it.h + 18 * k;
          }
        },
      }
    : null;
  const rule = divider(ctx, { x: pad, maxW, k, tone, center, W });

  /** One huge line in the poster face: the tip number or the stat. */
  const giant = (text: string, max: number, min: number): Block => {
    const st = { ...poster(a, -0.02), upper: false };
    const g = fit(ctx, text, { ...st, max, min, maxW, maxLines: 1 });
    if (g.overflow) warnings.push("The big figure doesn't fit. Shorten it.");
    const h = g.size * 0.9;
    return { h, draw: (y) => drawLines(ctx, { lines: g.lines, size: g.size, lineHeight: 1, style: st }, tx, y - g.size * 0.05, headFill(ctx, tone, y, y + h), talign) };
  };

  let blocks: Parameters<typeof stack>[0];
  switch (variant) {
    case "number":
      blocks = [chip, num?.numeral ? giant(num.numeral, 320 * k, 140 * k) : null, headBlock, rule, body];
      break;
    case "quote": {
      const markSize = 240 * k;
      const markW = markSize * 0.42;
      const attribution = d.body.split("\n").map((l) => l.trim().replace(BULLET, "")).filter(Boolean).join(" ");
      const by = measureLines(ctx, attribution && !/^[—–-]/.test(attribution) ? `— ${attribution}` : attribution, { weight: 500, family: a.sans }, 30 * k, maxW, 1.35, 3);
      if (by.overflow) warnings.push("Attribution is cut off. Keep it to a name and a role.");
      blocks = [
        chip,
        { h: markSize * 0.42, draw: (y) => void quoteMark(ctx, a, center ? W / 2 - markW / 2 : pad, y, markSize, tone) },
        headBlock,
        by.lines.length > 0 && rule,
        by.lines.length > 0 && { h: by.size * (1 + (by.lines.length - 1) * 1.35), draw: (y) => drawLines(ctx, by, tx, y, ink(d.theme, 0.8), talign) },
      ];
      break;
    }
    case "stat":
      if (d.heading.trim().length > 8) warnings.push("Keep the figure short (like 72% or 3×). Put the explanation in the text.");
      blocks = [chip, giant(d.heading.trim() || " ", 380 * k, 100 * k), rule, body];
      break;
    case "checklist": {
      const rowsText = d.body.split("\n").map((l) => l.trim().replace(BULLET, "")).filter(Boolean);
      if (rowsText.length > 6) warnings.push("Checklists read best with 6 rows or fewer. Split it across two slides.");
      const bd = 52 * k;
      const inner = maxW - 20 * k - bd - 24 * k - 28 * k;
      const rows = rowsText.slice(0, 6).map((t) => {
        const m = measureLines(ctx, t, { weight: 500, family: a.sans }, 32 * k, inner, 1.3, 2);
        if (m.overflow) warnings.push("A checklist row is cut off. Keep each row to a line or two.");
        const th = m.size * (1 + (m.lines.length - 1) * 1.3);
        return { m, th, h: Math.max(88 * k, th + 40 * k) };
      });
      const gap = 16 * k;
      blocks = [
        chip,
        headBlock,
        rows.length > 0 && {
          h: rows.reduce((t, r) => t + r.h, 0) + gap * (rows.length - 1),
          draw: (y) => {
            let ry = y;
            rows.forEach((r, i) => {
              card(ctx, pad, ry, maxW, r.h, Math.min(r.h / 2, 44 * k), tone, backdrop);
              badge(ctx, a, pad + 20 * k + bd / 2, ry + r.h / 2, bd, String(i + 1), 26 * k, tone);
              drawLines(ctx, r.m, pad + 20 * k + bd + 24 * k, ry + (r.h - r.th) / 2, ink(d.theme));
              ry += r.h + gap;
            });
          },
        },
      ];
      if (!rows.length) warnings.push("Write one item per line in the text.");
      break;
    }
    case "split":
      blocks = [chip, headBlock, rule, body];
      break;
    case "plans": {
      const plans = d.body
        .split("\n")
        .map((l) => stripPlanLetter(l.trim().replace(BULLET, "")))
        .filter(Boolean)
        .map((t) => t.charAt(0).toUpperCase() + t.slice(1));
      if (plans.length < 2 || plans.length > 4) warnings.push("Write 2 to 4 plans, one per line. The last one is highlighted as the pick.");
      const shown = plans.slice(0, 4);
      const letterSt = { ...poster(a, 0), upper: true };
      const letterSize = 56 * k;
      const lw = 64 * k;
      const inner = maxW - 36 * k - lw - 20 * k - 32 * k;
      const rows = shown.map((t) => {
        const m = measureLines(ctx, t, { weight: 500, family: a.sans }, 32 * k, inner, 1.3, 2);
        if (m.overflow) warnings.push("A plan is cut off. Keep each to a line or two.");
        const th = m.size * (1 + (m.lines.length - 1) * 1.3);
        return { m, th, h: Math.max(104 * k, th + 44 * k) };
      });
      const gap = 18 * k;
      blocks = [
        chip,
        headBlock,
        rows.length > 0 && {
          h: rows.reduce((t, r) => t + r.h, 0) + gap * (rows.length - 1),
          draw: (y) => {
            let ry = y;
            rows.forEach((r, i) => {
              const pick = i === rows.length - 1 && rows.length > 1;
              const radius = Math.min(r.h / 2, 44 * k);
              if (pick) highlightCard(ctx, pad, ry, maxW, r.h, radius, tone);
              else card(ctx, pad, ry, maxW, r.h, radius, tone, backdrop);
              const letter = "ABCD"[i];
              const lx = pad + 36 * k;
              drawLines(ctx, { lines: [letter], size: letterSize, lineHeight: 1, style: letterSt }, lx, ry + (r.h - letterSize) / 2 + 2 * k, pick ? COLORS.dark : headFill(ctx, tone, ry, ry + r.h));
              drawLines(ctx, r.m, lx + lw + 20 * k, ry + (r.h - r.th) / 2, pick ? COLORS.dark : ink(d.theme));
              ry += r.h + gap;
            });
          },
        },
      ];
      break;
    }
    default: {
      const photoBlock: Block | null = showInset
        ? {
            h: insetH,
            draw: (y) => photoFrame(ctx, insetImg, d.inset, pad, y, maxW, insetH, k, tone),
          }
        : null;
      blocks = [photoBlock, chip, headBlock, rule, body];
    }
  }

  const block = stack(blocks, 30 * k);
  const avail = band.bottom - band.top;
  const y = placeY(band, block.h, L, H);
  if (block.h > avail) warnings.push("Too much text for one slide. Split it across two, or make the text smaller.");
  else {
    const out = bandWarning(band, y, block.h);
    if (out) warnings.push(out);
  }
  block.draw(y);
  const logo = resolveLogo(d.logo, { show: false, place: "top-right" });
  // Light emblem on dark backgrounds, dark on ivory.
  if (logo.show) placeLogo(ctx, a, onLight(d.theme) ? "dark" : "light", { left: pad, right: W - pad, top: band.top * 0.7, bottom: band.bottom }, 110 * k0 * logo.size, logo.place);
  return warnings;
}

/* ───────── Photo slide: one full-bleed photo with an optional caption ───────── */

export interface PhotoDraft {
  photo: Photo | null;
  label: string;
  caption: string;
  emblem: boolean;
  textLayout?: TextLayout;
  /** Size and position of the emblem; `emblem` says whether it shows. */
  logo?: LogoLayout;
}

export const photoDefaults: PhotoDraft = {
  photo: null,
  label: "Kyoto",
  caption: "",
  emblem: false,
};

export function renderPhoto(ctx: CanvasRenderingContext2D, f: Format, d: PhotoDraft, a: Assets): string[] {
  const { w: W, h: H } = f;
  const L = resolveLayout(d.textLayout, { position: "bottom" });
  a = withFont(a, d.textLayout?.font);
  const k0 = W / 1080;
  const k = k0 * L.size;
  const pad = 84 * k0;
  const center = L.align === "center";
  const band = safeBand(f);
  const warnings: string[] = [];
  const img = d.photo ? media(a, d.photo) : undefined;
  if (img && d.photo) cover(ctx, img, 0, 0, W, H, d.photo);
  else {
    emptySlot(ctx, 0, 0, W, H);
    warnings.push("Add a photo.");
  }
  const hasText = d.label.trim() || d.caption.trim();
  if (hasText) {
    // Shade on the side the text sits.
    if (L.position === "middle") {
      ctx.fillStyle = shade(SCRIM.behindText * 0.75);
      ctx.fillRect(0, 0, W, H);
    } else {
      const g = L.position === "top" ? ctx.createLinearGradient(0, 0, 0, H * 0.55) : ctx.createLinearGradient(0, H, 0, H * 0.45);
      g.addColorStop(0, shade(SCRIM.behindText));
      g.addColorStop(1, shade(0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
  }
  decorate(ctx, W, H, "dark", true);
  const backdrop = snapshot(ctx);
  const cap = measureLines(ctx, d.caption, heading(a, 600, -0.015), 50 * k, W - pad * 2, 1.12, 3);
  if (cap.overflow) warnings.push("Caption is cut off. Keep it short.");
  const block = stack(
    [
      labelBlock(ctx, a, d.label, { x: pad, center, W, size: 20 * k * L.chip, tone: "dark", bd: backdrop }),
      cap.lines.length > 0 && {
        h: cap.size * (1 + (cap.lines.length - 1) * 1.12),
        draw: (y: number) => drawLines(ctx, cap, center ? W / 2 : pad, y, COLORS.white, center ? "center" : "left"),
      },
    ],
    22 * k,
  );
  const y = placeY(band, block.h, L, H);
  const out = bandWarning(band, y, block.h);
  if (out && hasText) warnings.push(out);
  block.draw(y);
  const logo = resolveLogo({ ...d.logo, show: d.emblem }, { show: false, place: "top-right" });
  if (logo.show) placeLogo(ctx, a, "light", { left: pad, right: W - pad, top: band.top * 0.7, bottom: band.bottom }, 110 * k0 * logo.size, logo.place);
  return warnings;
}

/* ───────── End slide: the call to action ───────── */

export interface EndDraft {
  theme: Theme;
  photo: Photo | null;
  headline: string;
  body: string;
  cta: string;
  textLayout?: TextLayout;
  /** The emblem sits above the headline ("inline") unless moved or hidden here. */
  logo?: LogoLayout;
}

export const endDefaults: EndDraft = {
  theme: "dark",
  photo: null,
  headline: "Save this for later",
  body: "Follow @yourbrand for more.",
  cta: "Share it with a friend",
};

export function renderEnd(ctx: CanvasRenderingContext2D, f: Format, d: EndDraft, a: Assets): string[] {
  const { w: W, h: H } = f;
  const L = resolveLayout(d.textLayout, { position: "middle", align: "center" });
  a = withFont(a, d.textLayout?.font);
  const k0 = W / 1080;
  const k = k0 * L.size;
  const pad = 96 * k0;
  const band = safeBand(f);
  const warnings: string[] = [];
  const light = onLight(d.theme);
  paint(ctx, W, H, d.theme, d.photo, a, 0.65);
  const tone = toneOf(d.theme);
  const maxW = W - pad * 2;
  const center = L.align === "center";
  const cx = center ? W / 2 : pad;
  const talign = center ? "center" : "left";
  const logo = resolveLogo(d.logo, { show: true, place: "inline" });
  const inlineLogo = logo.show && logo.place === "inline";
  const emblemH = 200 * k * logo.size;

  const headSt = poster(a, 0.005);
  const head = fit(ctx, d.headline || " ", { ...headSt, max: 104 * k, min: 56 * k, maxW, maxLines: 3 });
  const headH = head.size * (1 + (head.lines.length - 1) * 0.95);
  const body = measureLines(ctx, d.body, { weight: 400, family: a.sans }, 36 * k, maxW * 0.9, 1.4, 4);
  if (head.overflow) warnings.push("Headline is too long.");
  if (body.overflow) warnings.push("Message is cut off. Shorten it.");
  const cta = buttonSize(ctx, a, d.cta, 32 * k);

  const block = stack(
    [
      inlineLogo && { h: emblemH, draw: (y: number) => emblem(ctx, a, light ? "dark" : "light", center ? cx - logoWidth(a, emblemH) / 2 : cx, y, emblemH) },
      { h: headH, draw: (y) => drawLines(ctx, { lines: head.lines, size: head.size, lineHeight: 0.95, style: headSt }, cx, y, headFill(ctx, tone, y, y + headH), talign) },
      body.lines.length > 0 && { h: body.size * (1 + (body.lines.length - 1) * 1.4), draw: (y) => drawLines(ctx, body, cx, y, ink(d.theme, 0.85), talign) },
      d.cta.trim() && {
        h: cta.h,
        draw: (y) => drawButton(ctx, a, d.cta, center ? cx - cta.w / 2 : cx, y, 32 * k, tone),
      },
    ],
    44 * k,
  );
  const y = placeY(band, block.h, L, H);
  const out = bandWarning(band, y, block.h);
  if (out) warnings.push(out);
  block.draw(y);
  if (logo.show && !inlineLogo) placeLogo(ctx, a, light ? "dark" : "light", { left: pad, right: W - pad, top: band.top, bottom: band.bottom }, 120 * k0 * logo.size, logo.place);
  return warnings;
}
