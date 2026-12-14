import {
  COLORS,
  drawLines,
  fit,
  ink,
  shade,
  SCRIM,
  measureLines,
  media,
  onLight,
  snapshot,
  stack,
  type Assets,
  type Photo,
  type Theme,
  placeY,
  bandWarning,
  resolveLayout,
  resolveLogo,
  placeLogo,
  withFont,
  type TextLayout,
  type LogoLayout,
} from "../draw";
import { safeBand, type Format, type FormatId } from "../formats";
import { backdrop as paint, badge, card, divider, drawLabel, field, headFill, heading, labelSize, photoFrame, poster, styleId } from "../style";

export type QuestionVariant = "ask" | "thisorthat" | "poll" | "answer";

export interface QuestionDraft {
  variant: QuestionVariant;
  theme: Theme;
  photo: Photo | null;
  photoA: Photo | null;
  photoB: Photo | null;
  eyebrow: string;
  question: string;
  options: string[];
  answer: string;
  slide: string;
  footer: string;
  /** Size and position of the main block (the footer stays put). */
  textLayout?: TextLayout;
  /** The emblem sits bottom-left beside the handle unless moved, resized or hidden here. */
  logo?: LogoLayout;
}

export const questionFormats: FormatId[] = ["post", "square", "story"];

export const VARIANT_EYEBROW: Record<QuestionVariant, string> = {
  ask: "Ask us anything",
  thisorthat: "This or that",
  poll: "Quick poll",
  answer: "You asked",
};

export const questionDefaults: QuestionDraft = {
  variant: "ask",
  theme: "dark",
  photo: null,
  photoA: null,
  photoB: null,
  eyebrow: VARIANT_EYEBROW.ask,
  question: "What do you want to know about travelling Japan with kids?",
  options: ["Tokyo", "Kyoto"],
  answer: "",
  slide: "",
  footer: "@yourbrand",
};

export function renderQuestion(ctx: CanvasRenderingContext2D, f: Format, d: QuestionDraft, a: Assets): string[] {
  const { w: W, h: H } = f;
  const L = resolveLayout(d.textLayout, { position: "middle" });
  a = withFont(a, d.textLayout?.font);
  const k0 = W / 1080;
  const k = k0 * L.size; // text and its spacing
  const pad = 84 * k0;
  const band = safeBand(f);
  const warnings: string[] = [];
  const light = onLight(d.theme);
  const tone = light ? "light" : "dark";
  const maxW = W - pad * 2;
  const text = ink(d.theme);

  if (d.theme === "photo" && !d.photo) warnings.push("Add a background photo or switch to a solid theme.");
  paint(ctx, W, H, d.theme, d.photo, a, 0.62);
  const backdrop = snapshot(ctx);

  const eyebrowStyle = poster(a, 0.01);
  const qSt = heading(a, 600, -0.015);
  const eyebrow = fit(ctx, d.eyebrow || VARIANT_EYEBROW[d.variant], { ...eyebrowStyle, max: (d.variant === "answer" ? 30 : 104) * k, min: 26 * k, maxW, maxLines: d.variant === "answer" ? 1 : 2 });
  const head = { lines: eyebrow.lines, size: eyebrow.size, lineHeight: 0.95, style: eyebrowStyle };
  const headH = head.size * (1 + (head.lines.length - 1) * 0.95);
  const hFill = (y: number) => headFill(ctx, tone, y, y + headH);

  const blocks: Parameters<typeof stack>[0] = [];

  if (d.variant === "ask") {
    const q = fit(ctx, d.question || " ", { ...qSt, max: 64 * k, min: 36 * k, maxW: maxW - 96 * k, maxLines: 4 });
    const ql = { lines: q.lines, size: q.size, lineHeight: 1.12, style: qSt };
    const qh = ql.size * (1 + (ql.lines.length - 1) * 1.12);
    const fieldH = 84 * k;
    const cardH = 48 * k + qh + 36 * k + fieldH + 48 * k;
    if (q.overflow) warnings.push("Question is too long. Shorten it.");
    blocks.push(
      { h: headH, draw: (y) => drawLines(ctx, head, pad, y, hFill(y)) },
      {
        h: cardH,
        draw: (y) => {
          card(ctx, pad, y, maxW, cardH, 44 * k, tone, backdrop);
          drawLines(ctx, ql, pad + 48 * k, y + 48 * k, text);
          const fy = y + 48 * k + qh + 36 * k;
          field(ctx, pad + 48 * k, fy, maxW - 96 * k, fieldH, tone);
          drawLines(ctx, { lines: ["Type your question…"], size: 28 * k, lineHeight: 1, style: { weight: 400, family: a.sans } }, pad + 84 * k, fy + (fieldH - 28 * k) / 2, ink(d.theme, 0.55));
        },
      },
    );
  }

  if (d.variant === "poll") {
    const q = measureLines(ctx, d.question, qSt, 56 * k, maxW, 1.12, 3);
    if (q.overflow) warnings.push("Question is too long. Shorten it.");
    const opts = d.options.map((o) => o.trim()).filter(Boolean).slice(0, 4);
    if (opts.length < 2) warnings.push("Add at least two options.");
    const rowH = 104 * k;
    blocks.push(
      { h: headH, draw: (y) => drawLines(ctx, head, pad, y, hFill(y)) },
      q.lines.length > 0 && { h: q.size * (1 + (q.lines.length - 1) * 1.12), draw: (y) => drawLines(ctx, q, pad, y, text) },
      opts.length > 0 && {
        h: opts.length * rowH + (opts.length - 1) * 20 * k,
        draw: (y) => {
          opts.forEach((o, i) => {
            const ry = y + i * (rowH + 20 * k);
            card(ctx, pad, ry, maxW, rowH, rowH / 2, tone, backdrop);
            const cd = 64 * k;
            const cx = pad + 20 * k;
            badge(ctx, a, cx + cd / 2, ry + rowH / 2, cd, "ABCD"[i], 30 * k, tone);
            const oSt = { ...heading(a, 500, 0), weight: 500 };
            const ol = fit(ctx, o, { ...oSt, max: 38 * k, min: 26 * k, maxW: maxW - cd - 80 * k, maxLines: 1 });
            drawLines(ctx, { lines: ol.lines, size: ol.size, lineHeight: 1, style: oSt }, cx + cd + 28 * k, ry + (rowH - ol.size) / 2, text);
          });
        },
      },
    );
  }

  if (d.variant === "thisorthat") {
    const stacked = H / W > 1.5;
    const gap = 28 * k;
    const tileW = stacked ? maxW : (maxW - gap) / 2;
    const sub = measureLines(ctx, d.question, { ...heading(a, 500, 0), weight: 500 }, 40 * k, maxW, 1.15, 2);
    const subH = sub.lines.length ? sub.size * (1 + (sub.lines.length - 1) * 1.15) + 40 * k : 0;
    // Room left for the tiles once the headline, question and footer are placed.
    const room = band.bottom - band.top - 136 * k - headH - 40 * k - subH;
    const tileH = stacked ? Math.min(600 * k, (room - gap) / 2) : Math.min(tileW * 1.25, room);
    const labels = [d.options[0] ?? "", d.options[1] ?? ""];
    blocks.push(
      { h: headH, draw: (y) => drawLines(ctx, head, pad, y, hFill(y)) },
      sub.lines.length > 0 && { h: sub.size * (1 + (sub.lines.length - 1) * 1.15), draw: (y) => drawLines(ctx, sub, pad, y, ink(d.theme, 0.85)) },
      {
        h: stacked ? tileH * 2 + gap : tileH,
        draw: (y) => {
          [d.photoA, d.photoB].forEach((p, i) => {
            const tx = stacked ? pad : pad + i * (tileW + gap);
            const ty = stacked ? y + i * (tileH + gap) : y;
            const img = p ? media(a, p) : undefined;
            photoFrame(ctx, img, p, tx, ty, tileW, tileH, k, tone, () => {
              const g = ctx.createLinearGradient(0, ty + tileH * 0.5, 0, ty + tileH);
              g.addColorStop(0, shade(0));
              g.addColorStop(1, shade(SCRIM.behindText));
              ctx.fillStyle = g;
              ctx.fillRect(tx, ty, tileW, tileH);
            });
            // Stacked tiles: label bottom-left, clear of the central "OR" badge.
            const style = poster(a, 0);
            const lf = fit(ctx, labels[i] || " ", { ...style, max: 46 * k, min: 26 * k, maxW: stacked ? tileW / 2 - 90 * k : tileW - 56 * k, maxLines: 2 });
            const lh = lf.size * (1 + (lf.lines.length - 1) * 0.95);
            if (stacked) drawLines(ctx, { lines: lf.lines, size: lf.size, lineHeight: 0.95, style }, tx + 36 * k, ty + tileH - 32 * k - lh, COLORS.white);
            else drawLines(ctx, { lines: lf.lines, size: lf.size, lineHeight: 0.95, style }, tx + tileW / 2, ty + tileH - 32 * k - lh, COLORS.white, "center");
          });
          // "OR" badge where the tiles meet
          const r = 58 * k;
          const cx = stacked ? pad + tileW / 2 : pad + tileW + gap / 2;
          const cy = stacked ? y + tileH + gap / 2 : y + tileH / 2;
          if (styleId() === "glass") {
            ctx.save();
            ctx.shadowColor = shade(0.45);
            ctx.shadowBlur = 24 * k;
            ctx.beginPath();
            ctx.arc(cx, cy, r * 0.98, 0, Math.PI * 2);
            ctx.fillStyle = shade(0.01);
            ctx.fill();
            ctx.restore();
          }
          badge(ctx, a, cx, cy, r * 2, "or", 40 * k, tone, true);
        },
      },
    );
    if (!d.photoA || !d.photoB) warnings.push("Add a photo for each option.");
  }

  if (d.variant === "answer") {
    const q = fit(ctx, d.question ? `“${d.question.replace(/^["“]|["”]$/g, "")}”` : " ", { ...qSt, max: 62 * k, min: 38 * k, maxW, maxLines: 4 });
    const ql = { lines: q.lines, size: q.size, lineHeight: 1.12, style: qSt };
    const ans = measureLines(ctx, d.answer, { weight: 400, family: a.sans }, 34 * k, maxW, 1.45, f.id === "square" ? 8 : 12);
    if (q.overflow) warnings.push("Question is too long. Shorten it.");
    if (ans.overflow) warnings.push("Answer is cut off. Split it across two slides.");
    if (!d.answer.trim()) warnings.push("Write your answer.");
    blocks.push(
      {
        h: labelSize(ctx, a, d.eyebrow || "You asked", 20 * k).h,
        draw: (y) => {
          drawLabel(ctx, a, d.eyebrow || "You asked", pad, y, 20 * k, tone, backdrop);
          if (d.slide.trim()) {
            const sw = labelSize(ctx, a, d.slide, 20 * k).w;
            drawLabel(ctx, a, d.slide, W - pad - sw, y, 20 * k, tone, backdrop);
          }
        },
      },
      { h: ql.size * (1 + (ql.lines.length - 1) * 1.12), draw: (y) => drawLines(ctx, ql, pad, y, text) },
      divider(ctx, { x: pad, maxW, k, tone, center: false, W }),
      ans.lines.length > 0 && { h: ans.size * (1 + (ans.lines.length - 1) * 1.45), draw: (y) => drawLines(ctx, ans, pad, y, ink(d.theme, 0.88)) },
    );
  }

  const block = stack(blocks, 40 * k);
  const footH = 96 * k0;
  const area = { top: band.top, bottom: band.bottom - footH - 40 * k0 };
  const avail = area.bottom - area.top;
  const y = placeY(area, block.h, L, H);
  if (block.h > avail) warnings.push("Too much content for this format. Shorten it or make the text smaller.");
  else {
    const out = bandWarning(area, y, block.h);
    if (out) warnings.push(out);
  }
  block.draw(y);

  // Footer: emblem + handle
  const fy = band.bottom - footH;
  const logo = resolveLogo(d.logo, { show: true, place: "bottom-left" });
  if (logo.show) placeLogo(ctx, a, light ? "dark" : "light", { left: pad, right: W - pad, top: band.top, bottom: band.bottom }, footH * logo.size, logo.place);
  if (d.footer.trim()) {
    drawLines(ctx, { lines: [d.footer.trim()], size: 26 * k0, lineHeight: 1, style: { weight: 500, family: a.sans } }, W - pad, fy + (footH - 26 * k0) / 2, ink(d.theme, 0.8), "right");
  }
  return warnings;
}
