import { COLORS, light, shade, cover, media, drawLines, emptySlot, fit, measureLines, placeY, bandWarning, resolveLayout, resolveLogo, placeLogo, withFont, snapshot, stack, textWidth, type Assets, type Photo, type TextLayout, type LogoLayout } from "../draw";
import { safeBand, type Format, type FormatId } from "../formats";
import { backdrop as paint, decorate, divider, drawLabel, headFill, heading, labelSize, photoFrame, poster, styleId, withStyle, type Tone } from "../style";
import type { StyleId } from "@/lib/brand/styles";
import { renderCustom, type CustomLayout } from "../custom";
import { currentScope } from "../scope";

export interface ThumbnailDraft {
  photo: Photo | null;
  /** left, bottom, split: text over or beside the photo. type: big title on colour, no photo. framed: the photo in a frame, the title beside or below it. */
  layout: "left" | "bottom" | "split" | "type" | "framed" | "custom";
  /** The layout itself when `layout` is "custom" (lib/studio/custom.ts). */
  custom?: CustomLayout;
  /** Photos 2 and 3 for custom layouts that use several (photo 1 is `photo`). */
  photos?: (Photo | null)[];
  panel: "dark" | "light";
  eyebrow: string;
  title: string;
  subtitle: string;
  shade: number;
  emblem: boolean;
  accent: boolean;
  /** Size and fine-tune for every layout; position for Left and Bottom; alignment for Bottom. */
  textLayout?: TextLayout;
  /** Size and position of the emblem; `emblem` above says whether it shows. */
  logo?: LogoLayout;
  /** Design style for this thumbnail; unset follows the brand kit (or the carousel, for a cover). */
  style?: StyleId;
}

export const thumbnailFormats: FormatId[] = ["youtube", "post", "story", "pin", "square"];

export const thumbnailDefaults: ThumbnailDraft = {
  photo: null,
  layout: "left",
  panel: "dark",
  eyebrow: "Japan",
  title: "Two weeks in Japan with kids",
  subtitle: "Everything we booked, and when",
  shade: 0.85,
  emblem: true,
  accent: true,
};

export function renderThumbnail(ctx: CanvasRenderingContext2D, f: Format, d: ThumbnailDraft, a: Assets): string[] {
  return withStyle(d.style, () => {
    if (d.layout === "custom" && d.custom) {
      const content = { eyebrow: d.eyebrow, title: d.title, body: d.subtitle, cta: "", handle: currentScope().handle, photos: [d.photo, ...(d.photos ?? [])] };
      return renderCustom(ctx, f, d.custom.spec, content, withFont(a, d.textLayout?.font));
    }
    if (d.layout === "type" || d.layout === "framed") return renderOnColour(ctx, f, d, a);
    return renderPhotoLayouts(ctx, f, { ...d, layout: d.layout === "custom" ? "bottom" : d.layout }, a);
  });
}

function renderPhotoLayouts(ctx: CanvasRenderingContext2D, f: Format, d: ThumbnailDraft, a: Assets): string[] {
  const { w: W, h: H } = f;
  const warnings: string[] = [];
  const landscape = W > H;
  const L = resolveLayout(d.textLayout, { position: d.layout === "bottom" ? "bottom" : "middle" });
  a = withFont(a, d.textLayout?.font);
  const k0 = Math.min(W, H) / 720; // 1 on YouTube
  const k = k0 * L.size; // text and its spacing
  const pad = 64 * k0;
  const center = d.layout === "bottom" && L.align === "center";
  const logo = resolveLogo({ ...d.logo, show: d.emblem }, { show: true, place: "top-right" });
  const band = safeBand(f);
  const img = d.photo ? media(a, d.photo) : undefined;
  const ivoryPanel = d.layout === "split" && d.panel === "light";

  // Photo region
  let photoRect = { x: 0, y: 0, w: W, h: H };
  // Split/portrait: the photo fills the frame and the panel is laid over its lower part.
  if (d.layout === "split" && landscape) photoRect = { x: W * 0.36, y: 0, w: W * 0.64, h: H };
  if (img && d.photo) cover(ctx, img, photoRect.x, photoRect.y, photoRect.w, photoRect.h, d.photo);
  else {
    emptySlot(ctx, photoRect.x, photoRect.y, photoRect.w, photoRect.h);
    warnings.push("Add a photo.");
  }

  /**
   * Shading sized to the text: full strength behind every line (so long titles stay readable),
   * fading out beyond it. The live contrast check warns if the slider is set too low.
   */
  const shadeBehind = (top: number, right: number, bottom: number) => {
    const s = d.shade;
    if (d.layout === "left") {
      const r = Math.min(0.95, right / W);
      const g = ctx.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, shade(s));
      g.addColorStop(r, shade(s * 0.8));
      g.addColorStop(Math.min(1, r + 0.25), shade(0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      if (!landscape) {
        ctx.fillStyle = shade(s * 0.35);
        ctx.fillRect(0, 0, W, H);
      }
    } else if (d.layout === "bottom") {
      // Full shade behind the text, fading out above and below it.
      const t = top / H;
      const b = bottom / H;
      const g = ctx.createLinearGradient(0, 0, 0, H);
      if (t > 0.02) g.addColorStop(Math.max(0, t - 0.22), shade(0));
      g.addColorStop(Math.max(0, t - 0.02), shade(s * 0.8));
      if (b + 0.24 < 1) {
        g.addColorStop(Math.min(1, b + 0.02), shade(s * 0.8));
        g.addColorStop(b + 0.24, shade(0));
      } else g.addColorStop(1, shade(s));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
  };
  let backdrop: HTMLCanvasElement | undefined;

  /** Split panel (sized to the text on portrait formats), emblem vignette, then the glass backdrop. */
  const finishBackground = (panelTop: number) => {
    if (d.layout === "split") {
      // Glass and playful slant the panel's edge; the other styles keep it straight and mark it.
      const st = styleId();
      const slant = st === "glass" || st === "playful";
      const edgeX = landscape ? W * (slant ? 0.42 : 0.38) : 0;
      ctx.save();
      ctx.beginPath();
      if (landscape) {
        ctx.moveTo(0, 0);
        ctx.lineTo(slant ? W * 0.46 : edgeX, 0);
        ctx.lineTo(slant ? W * 0.38 : edgeX, H);
        ctx.lineTo(0, H);
        ctx.closePath();
      } else {
        const r = st === "glass" || st === "playful" ? 56 * k0 : 0;
        ctx.roundRect(0, panelTop, W, H - panelTop + 60 * k0, [r, r, 0, 0]);
      }
      ctx.fillStyle = d.panel === "light" ? COLORS.page : COLORS.dark;
      if (st === "glass") {
        ctx.shadowColor = shade(0.4);
        ctx.shadowBlur = 40 * k0;
      }
      ctx.fill();
      ctx.restore();
      // The seam between panel and photo.
      const seam = st === "bold" ? 16 * k0 : st === "tech" ? 3 * k0 : st === "editorial" ? 1.5 * k0 : st === "playful" ? 8 * k0 : 0;
      if (seam) {
        ctx.save();
        ctx.fillStyle = st === "editorial" ? light(0.6) : d.panel === "light" ? COLORS.accent : COLORS.accentMid;
        if (!landscape) ctx.fillRect(0, panelTop - seam, W, seam);
        else if (slant) {
          ctx.beginPath();
          ctx.moveTo(W * 0.46, 0);
          ctx.lineTo(W * 0.46 + seam, 0);
          ctx.lineTo(W * 0.38 + seam, H);
          ctx.lineTo(W * 0.38, H);
          ctx.fill();
        } else ctx.fillRect(edgeX, 0, seam, H);
        ctx.restore();
      }
    }
    decorate(ctx, W, H, "dark", true);
    // Soft top vignette so the emblem reads on bright skies
    if (logo.show && logo.place.startsWith("top")) {
      const g = ctx.createLinearGradient(0, 0, 0, H * 0.25);
      g.addColorStop(0, shade(0.35));
      g.addColorStop(1, shade(0));
      ctx.fillStyle = g;
      ctx.fillRect(photoRect.x, 0, photoRect.w, Math.min(H * 0.25, d.layout === "split" && !landscape ? panelTop : H));
    }
    backdrop = snapshot(ctx);
  };

  // Text column
  const maxW = d.layout === "split" ? (landscape ? W * 0.36 - pad * 1.2 : W - pad * 2) : d.layout === "left" && landscape ? W * 0.5 : W - pad * 2;
  const text = ivoryPanel ? COLORS.dark : COLORS.white;
  const soft = ivoryPanel ? shade(0.78) : light(0.88);

  const chipSize = 19 * k * L.chip;
  const tone = ivoryPanel ? "light" : "dark";
  const chipW = () => labelSize(ctx, a, d.eyebrow, chipSize).w;
  const chip = d.eyebrow.trim()
    ? {
        h: labelSize(ctx, a, d.eyebrow, chipSize).h,
        draw(y: number) {
          const w = chipW();
          // On the ivory panel there's no photo to blur, so glass draws an outline.
          drawLabel(ctx, a, d.eyebrow, center ? (W - w) / 2 : tx, y, chipSize, tone, ivoryPanel ? undefined : backdrop);
        },
      }
    : null;

  const titleSt = poster(a, -0.01);
  const titleFit = fit(ctx, d.title || " ", {
    ...titleSt,
    max: (landscape ? 100 : 118) * k * (d.layout === "split" ? (landscape ? 0.8 : 0.72) : 1),
    min: 44 * k,
    maxW,
    maxLines: landscape || d.layout === "split" ? 3 : 4,
  });
  const title = { lines: titleFit.lines, size: titleFit.size, lineHeight: titleSt.upper ? 0.95 : 1.02, style: titleSt };
  const titleBlock = d.title.trim()
    ? { h: title.size * (1 + (title.lines.length - 1) * title.lineHeight), draw: (y: number) => drawLines(ctx, title, center ? W / 2 : tx, y, text, center ? "center" : "left") }
    : null;
  if (titleFit.overflow) warnings.push("Title is too long for this format. Shorten it.");
  if (d.title.trim().split(/\s+/).length > 6) warnings.push("Titles over 6 words are hard to read at thumbnail size.");

  const rule = d.accent ? divider(ctx, { x: pad, maxW: Math.min(maxW, W * 0.4), k, tone, center, W }) : null;
  const sub = measureLines(ctx, d.subtitle, { ...heading(a, 500, 0), weight: 500 }, (landscape ? 30 : 38) * k, maxW, 1.2, 2);
  const subBlock = sub.lines.length ? { h: sub.size * (1 + (sub.lines.length - 1) * 1.2), draw: (y: number) => drawLines(ctx, sub, center ? W / 2 : tx, y, soft, center ? "center" : "left") } : null;
  if (sub.overflow) warnings.push("Subtitle is cut off. Keep it to one or two short lines.");

  const block = stack([chip, titleBlock, rule, subBlock], 22 * k);

  const x = pad;
  const tx = x;
  let y: number;
  let panelTop = H;
  if (d.layout === "left" || d.layout === "bottom") {
    y = placeY(band, block.h, L, H);
    const out = bandWarning(band, y, block.h);
    if (out) warnings.push(out);
  } else if (landscape) y = (H - block.h) / 2 + L.nudge * H;
  else {
    // Panel starts at 58% of the height, or higher if the text needs the room.
    y = Math.min(H * 0.58 + pad * 0.9, band.bottom - block.h);
    panelTop = y - pad * 0.9;
    if (panelTop < H * 0.4) warnings.push("Text covers most of the photo. Shorten the title or subtitle.");
  }
  if (y < band.top && d.layout === "split") warnings.push("Text runs into the top of the frame.");
  const widest = Math.max(
    d.eyebrow.trim() ? chipW() : 0,
    ...title.lines.map((l) => textWidth(ctx, l, title.style, title.size)),
    ...sub.lines.map((l) => textWidth(ctx, l, sub.style, sub.size)),
  );
  shadeBehind(y, x + widest + pad * 0.5, y + block.h);
  finishBackground(panelTop);
  block.draw(y);

  // YouTube duration badge check
  if (f.id === "youtube" && d.layout === "bottom" && y + block.h > H - 70 && x + maxW > W - 160) {
    warnings.push("Text may sit under YouTube's duration badge (bottom right).");
  }

  if (logo.show) {
    const size = (landscape ? 104 : 132) * k0 * (f.id === "story" ? 0.8 : 1) * logo.size;
    const top = f.id === "story" ? 270 : pad * 0.6;
    const tone = ivoryPanel && logo.place.startsWith("bottom") ? "dark" : "light";
    placeLogo(ctx, a, tone, { left: pad * 0.6, right: W - pad * 0.6, top, bottom: band.bottom }, size, logo.place);
  }
  return warnings;
}

/**
 * The "type" and "framed" layouts: the background is the panel colour, not the photo. Type sets
 * the title huge and leaves the photo out; framed puts the photo in a frame (right half on
 * landscape formats, top half on the others) with the text beside or below it.
 */
function renderOnColour(ctx: CanvasRenderingContext2D, f: Format, d: ThumbnailDraft, a: Assets): string[] {
  const { w: W, h: H } = f;
  const warnings: string[] = [];
  const landscape = W > H;
  const framed = d.layout === "framed";
  const L = resolveLayout(d.textLayout, { position: framed && !landscape ? "top" : "middle" });
  a = withFont(a, d.textLayout?.font);
  const k0 = Math.min(W, H) / 720;
  const k = k0 * L.size;
  const pad = 64 * k0;
  const tone: Tone = d.panel === "light" ? "light" : "dark";
  const logo = resolveLogo({ ...d.logo, show: d.emblem }, { show: true, place: "top-right" });
  const logoSize = (landscape ? 104 : 132) * k0 * (f.id === "story" ? 0.8 : 1) * logo.size;
  const logoTop = f.id === "story" ? 270 : pad * 0.6;
  let band = safeBand(f);
  let maxW = landscape ? W * 0.78 : W - pad * 2;

  if (framed && landscape) maxW = W * 0.5 - pad * 1.6;
  const center = L.align === "center" && !(framed && landscape);
  const tx = center ? W / 2 : pad;
  const talign = center ? "center" : "left";
  // Set once the background (and frame) are drawn; labels blur it in the glass style.
  const bg: { canvas?: HTMLCanvasElement } = {};

  // Measure the text first, so the frame can take whatever room it leaves.
  const chipSize = 19 * k * L.chip;
  const chip = d.eyebrow.trim()
    ? {
        h: labelSize(ctx, a, d.eyebrow, chipSize).h,
        draw: (y: number) => {
          const w = labelSize(ctx, a, d.eyebrow, chipSize).w;
          drawLabel(ctx, a, d.eyebrow, center ? (W - w) / 2 : pad, y, chipSize, tone, bg.canvas);
        },
      }
    : null;
  const titleSt = poster(a, -0.01);
  // Caps run wide, so they start smaller; framed portrait titles share the height with the photo.
  const max = (framed ? (landscape ? 84 : titleSt.upper ? 76 : 88) : landscape ? 120 : 150) * k;
  const tf = fit(ctx, d.title || " ", { ...titleSt, max, min: 40 * k, maxW, maxLines: framed ? 3 : landscape ? 3 : 4 });
  if (tf.overflow) warnings.push("Title is too long for this format. Shorten it.");
  const lh = titleSt.upper ? 0.95 : 1.02;
  const titleH = tf.size * (1 + (tf.lines.length - 1) * lh);
  const title = d.title.trim() ? { h: titleH, draw: (y: number) => drawLines(ctx, { lines: tf.lines, size: tf.size, lineHeight: lh, style: titleSt }, tx, y, headFill(ctx, tone, y, y + titleH), talign) } : null;
  const rule = d.accent ? divider(ctx, { x: pad, maxW: Math.min(maxW, W * 0.4), k, tone, center, W }) : null;
  const sub = measureLines(ctx, d.subtitle, { ...heading(a, 500, 0), weight: 500 }, (landscape ? 30 : 36) * k, maxW, 1.2, 2);
  if (sub.overflow) warnings.push("Subtitle is cut off. Keep it to one or two short lines.");
  const subBlock = sub.lines.length ? { h: sub.size * (1 + (sub.lines.length - 1) * 1.2), draw: (y: number) => drawLines(ctx, sub, tx, y, tone === "light" ? shade(0.78) : light(0.88), talign) } : null;
  const block = stack([chip, title, rule, subBlock], 22 * k);

  paint(ctx, W, H, tone, null, a);
  if (framed) {
    const img = d.photo ? media(a, d.photo) : undefined;
    if (!img) warnings.push("Add a photo.");
    // Keep the frame clear of a logo in the top corners.
    const logoClear = logo.show && logo.place.startsWith("top") ? logoTop + logoSize + 20 * k0 : 0;
    if (landscape) {
      const top = Math.max(pad, logo.show && logo.place === "top-right" ? logoClear : 0);
      photoFrame(ctx, img, d.photo, W * 0.5, top, W * 0.5 - pad, H - pad - top, k0, tone);
    } else {
      const top = Math.max(band.top, logoClear);
      const gap = 44 * k0;
      const room = band.bottom - top - gap - block.h;
      const h = Math.round(Math.min(room, (band.bottom - top) * 0.6));
      if (h < (band.bottom - top) * 0.3) warnings.push("The text leaves little room for the photo. Shorten the title or subtitle.");
      photoFrame(ctx, img, d.photo, pad, top, W - pad * 2, Math.max(h, 40 * k0), k0, tone);
      band = { top: top + Math.max(h, 40 * k0) + gap, bottom: band.bottom };
    }
  }
  bg.canvas = snapshot(ctx);
  const y = placeY(band, block.h, L, H);
  const out = bandWarning(band, y, block.h);
  if (out) warnings.push(out);
  block.draw(y);

  if (logo.show) placeLogo(ctx, a, tone === "light" ? "dark" : "light", { left: pad * 0.6, right: W - pad * 0.6, top: logoTop, bottom: band.bottom }, logoSize, logo.place);
  return warnings;
}
