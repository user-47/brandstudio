import { COLORS, bandWarning, drawLines, emblem, fit, ink, measureLines, onLight, placeY, resolveLayout, resolveLogo, placeLogo, withFont, snapshot, stack, type Assets, type Photo, type TextLayout, type LogoLayout, type Theme } from "../draw";
import { safeBand, type Format, type FormatId } from "../formats";
import { backdrop as paint, badge, buttonSize, card, drawButton, drawLabel, headFill, heading, labelSize, poster } from "../style";

export interface GiveawayDraft {
  theme: Theme;
  photo: Photo | null;
  headline: string;
  prize: string;
  details: string;
  steps: string[];
  deadline: string; // yyyy-mm-dd
  deadlineNote: string;
  eligibility: string;
  partner: string;
  partnered: boolean;
  skillTesting: boolean;
  rules: string;
  platformLine: boolean;
  textLayout?: TextLayout;
  /** The emblem sits at the top of the text ("inline") unless moved, resized or hidden here. */
  logo?: LogoLayout;
}

export const giveawayFormats: FormatId[] = ["post", "square", "story"];

export const giveawayDefaults: GiveawayDraft = {
  theme: "photo",
  photo: null,
  headline: "Giveaway",
  prize: "Write the prize here",
  details: "One line on what's included.",
  steps: ["Follow @yourbrand", "Like and save this post", "Tag a friend who'd love this"],
  deadline: "",
  deadlineNote: "11:59 PM MT",
  eligibility: "Open to residents aged 18+.",
  partner: "",
  partnered: false,
  skillTesting: true,
  rules: "Full rules: yourbrand.com",
  platformLine: true,
};

export const PLATFORM_LINE = "This giveaway is not sponsored, endorsed or administered by, or associated with, Instagram.";
export const SKILL_LINE = "The selected entrant must correctly answer a skill-testing question to win.";

export function formatDeadline(ymd: string, note: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return "";
  const date = new Date(`${ymd}T12:00:00`).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" });
  return `Ends ${date}${note.trim() ? ` · ${note.trim()}` : ""}`;
}

export function renderGiveaway(ctx: CanvasRenderingContext2D, f: Format, d: GiveawayDraft, a: Assets): string[] {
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

  if (d.theme === "photo" && !d.photo) warnings.push("Add a photo or switch to a solid theme.");
  paint(ctx, W, H, d.theme, d.photo, a, 0.6);
  const backdrop = snapshot(ctx);

  // Measure
  const headStyle = poster(a, 0.01);
  const head = fit(ctx, d.headline || "Giveaway", { ...headStyle, max: 150 * k, min: 80 * k, maxW, maxLines: 1 });
  const headLines = { lines: head.lines, size: head.size, lineHeight: 1, style: headStyle };
  const prize = measureLines(ctx, d.prize, heading(a, 600, -0.015), 58 * k, maxW, 1.08, 3);
  const details = measureLines(ctx, d.details, { weight: 400, family: a.sans }, 30 * k, maxW, 1.35, 3);
  if (prize.overflow) warnings.push("Prize is cut off. Shorten it.");
  if (details.overflow) warnings.push("Details are cut off. Keep them to a line or two.");

  const steps = d.steps.map((s) => s.trim()).filter(Boolean).slice(0, 4);
  const inner = maxW - 80 * k;
  const stepSize = 32 * k;
  const numD = 54 * k;
  const stepLines = steps.map((s) => measureLines(ctx, s, { weight: 500, family: a.sans }, stepSize, inner - numD - 26 * k, 1.25, 2));
  const stepGap = 22 * k;
  const label = { lines: ["How to enter"], size: 20 * k, lineHeight: 1, style: { weight: 600, family: a.sans, track: 0.2, upper: true } };
  const rowH = stepLines.map((l) => Math.max(numD, l.size * (1 + (l.lines.length - 1) * 1.25)));
  const panelH = steps.length ? 40 * k + label.size + 28 * k + rowH.reduce((t, h) => t + h, 0) + stepGap * (steps.length - 1) + 40 * k : 0;

  const deadline = formatDeadline(d.deadline, d.deadlineNote);
  const pill = buttonSize(ctx, a, deadline, 30 * k);

  const fine = [d.eligibility.trim(), d.skillTesting ? SKILL_LINE : "", d.rules.trim(), d.platformLine ? PLATFORM_LINE : ""].filter(Boolean).join(" ");
  const fineLines = measureLines(ctx, fine, { weight: 400, family: a.sans }, 22 * k, maxW, 1.4, 7);

  const logo = resolveLogo(d.logo, { show: true, place: "inline" });
  const inlineLogo = logo.show && logo.place === "inline";
  const hasPartner = d.partnered || Boolean(d.partner.trim());
  const emblemH = 104 * k * logo.size;
  // The top row holds the inline emblem and the partnership label; drop it when neither is there.
  const topH = inlineLogo ? Math.max(112 * k, emblemH + 8 * k) : hasPartner ? 112 * k : 0;
  const block = stack(
    [
      { h: topH, draw: () => {} },
      { h: head.size, draw: (y) => drawLines(ctx, headLines, pad, y, headFill(ctx, tone, y, y + head.size)) },
      prize.lines.length > 0 && { h: prize.size * (1 + (prize.lines.length - 1) * 1.08), draw: (y) => drawLines(ctx, prize, pad, y, ink(d.theme)) },
      details.lines.length > 0 && { h: details.size * (1 + (details.lines.length - 1) * 1.35), draw: (y) => drawLines(ctx, details, pad, y, ink(d.theme, 0.8)) },
      panelH > 0 && {
        h: panelH,
        draw: (y) => {
          card(ctx, pad, y, maxW, panelH, 36 * k, tone, backdrop);
          drawLines(ctx, label, pad + 40 * k, y + 40 * k, light ? COLORS.accentText : COLORS.accentHi);
          let cy = y + 40 * k + label.size + 28 * k;
          stepLines.forEach((l, i) => {
            const cx = pad + 40 * k;
            badge(ctx, a, cx + numD / 2, cy + numD / 2, numD, String(i + 1), 26 * k, tone);
            const th = l.size * (1 + (l.lines.length - 1) * 1.25);
            drawLines(ctx, l, cx + numD + 26 * k, cy + (rowH[i] - th) / 2, ink(d.theme));
            cy += rowH[i] + stepGap;
          });
        },
      },
      Boolean(deadline) && { h: pill.h, draw: (y) => drawButton(ctx, a, deadline, pad, y, 30 * k, tone) },
      fineLines.lines.length > 0 && { h: fineLines.size * (1 + (fineLines.lines.length - 1) * 1.4), draw: (y) => drawLines(ctx, fineLines, pad, y, ink(d.theme, 0.7)) },
    ],
    30 * k,
  );

  const avail = band.bottom - band.top;
  const y0 = placeY(band, block.h, L, H);
  if (block.h > avail) warnings.push("Too much text for this format. Trim the details or steps, or make the text smaller.");
  else {
    const out = bandWarning(band, y0, block.h);
    if (out) warnings.push(out);
  }
  block.draw(y0);

  // Top row: emblem and partnership label, drawn at the top of the block
  if (inlineLogo) emblem(ctx, a, light ? "dark" : "light", pad, y0, emblemH);
  else if (logo.show) placeLogo(ctx, a, light ? "dark" : "light", { left: pad, right: W - pad, top: band.top, bottom: band.bottom }, 104 * k0 * logo.size, logo.place);
  if (d.partnered || d.partner.trim()) {
    const label = [d.partnered ? "#ad" : "", d.partner.trim() ? `With ${d.partner.trim()}` : ""].filter(Boolean).join(" · ");
    const { w, h } = labelSize(ctx, a, label, 20 * k);
    drawLabel(ctx, a, label, W - pad - w, y0 + (104 * k - h) / 2, 20 * k, tone, backdrop);
  }

  if (!deadline) warnings.push("Add an end date and time.");
  if (!d.eligibility.trim()) warnings.push("Say who can enter (country, age).");
  if (d.partner.trim() && !d.partnered) warnings.push("Partnered giveaways need a clear #ad label.");
  return warnings;
}
