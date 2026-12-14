import { contrast, lum, mix, nudge } from "@/lib/color";
import type { BrandKit, KitDraft } from "./kit";
import { inferStyle, styleRadius, type StyleId } from "./styles";

/**
 * Turns a brand's palette into the colours the studio canvas draws with. The model picks the
 * brand colours; this code derives everything else (surfaces, text-safe accents, gloss stops)
 * and nudges any colour that would fail WCAG AA, reporting each change in `fixes`.
 *
 * The roles mirror what TNC's tokens did (espresso → dark, ivory → page, champagne → accent…),
 * so every template keeps working unchanged for any brand.
 */
export interface StudioColors {
  /** Text, dark panels, photo shading. White text must pass 7:1 on it. */
  dark: string;
  /** Light page background. */
  page: string;
  /** Raised surfaces on the page. */
  raised: string;
  /** Supporting surface, gradients. */
  muted: string;
  /** The brand accent, exactly as the brand uses it (rules, chrome). */
  accent: string;
  /** Gloss stops for anything drawn against `dark` (headlines on dark, pills with dark text). */
  accentHi: string;
  accentMid: string;
  accentLo: string;
  /** Accent darkened until it passes 4.5:1 as small text on every light surface. */
  accentText: string;
  /** Decorative accent for lines and gradients only. */
  accentLine: string;
  /** Secondary text on light surfaces. */
  stone: string;
  /** Hairlines on light surfaces. */
  rule: string;
  /** A second brand colour, for decoration only (never behind or as text). */
  secondary: string;
  white: string;
}

export type Finish = "flat" | "gloss";
export type Corners = "sharp" | "soft" | "round";

export interface StudioTheme {
  colors: StudioColors;
  /** The visual language templates draw in (lib/brand/styles.ts). */
  style: StyleId;
  finish: Finish;
  /** Multiplies the templates' corner radii: sharp brands get square cards. */
  radius: number;
  /** The kit's own corner setting, before the style adjusts it (for designs that switch style). */
  baseRadius: number;
  fonts: { display: string; displayWeight: number; upper: boolean; body: string };
  logo: { src: string; darkSrc?: string; onDark: "white" | "original" | "custom" } | null;
  fixes: string[];
}

const WHITE = "#FFFFFF";
const BLACK = "#000000";

type PaletteInput = Pick<KitDraft["visual"], "palette">["palette"];

/** Picks the colour for a role, falling back to the darkest / lightest / most colourful. */
function pick(palette: PaletteInput) {
  const by = (role: string) => palette.find((c) => c.role === role)?.hex;
  const sorted = [...palette].sort((a, b) => lum(a.hex) - lum(b.hex));
  const dark = by("dark") ?? sorted[0]?.hex ?? "#1A1A1A";
  const page = by("light") ?? sorted.at(-1)?.hex ?? "#F7F5F2";
  const accent =
    by("accent") ?? by("secondary") ?? palette.find((c) => c.hex !== dark && c.hex !== page)?.hex ?? mix(dark, page, 0.5);
  const neutral = by("neutral");
  const secondary = by("secondary") ?? palette.find((c) => ![dark, page, accent].includes(c.hex))?.hex ?? mix(accent, dark, 0.4);
  return { dark, page, accent, neutral, secondary };
}

export function buildColors(palette: PaletteInput, finish: Finish = "flat"): { colors: StudioColors; fixes: string[] } {
  const fixes: string[] = [];
  const p = pick(palette);
  const note = (label: string, from: string, to: string, why: string) => {
    if (from.toUpperCase() !== to.toUpperCase()) fixes.push(`${label}: ${from.toUpperCase()} → ${to} (${why})`);
  };

  // Dark: white text on it (and on photos shaded with it) needs a strong ratio.
  const dark = nudge(p.dark, BLACK, (c) => contrast(WHITE, c) >= 7);
  note("Dark", p.dark, dark, "white text on it needs 7:1");

  // Page: dark text needs 7:1 for long body copy.
  const page = nudge(p.page, WHITE, (c) => contrast(dark, c) >= 7);
  note("Page", p.page, page, "body text on it needs 7:1");

  const raised = mix(page, WHITE, 0.55);
  const mutedBase = p.neutral && lum(p.neutral) > 0.35 ? p.neutral : mix(page, dark, 0.14);
  const muted = nudge(mutedBase, page, (c) => contrast(dark, c) >= 7);

  // Accent against dark: headlines on dark backgrounds and pills with dark text on them.
  const onDark = nudge(p.accent, WHITE, (c) => contrast(c, dark) >= 4.5);
  note("Accent on dark", p.accent, onDark, "too close to the dark colour for text; a lighter tint is used on dark backgrounds");
  let accentHi = onDark;
  let accentLo = onDark;
  if (finish === "gloss") {
    accentHi = mix(onDark, WHITE, 0.4);
    accentLo = nudge(mix(onDark, BLACK, 0.15), WHITE, (c) => contrast(c, dark) >= 4.5);
  }

  // Accent as small text on light surfaces.
  const lightest = [page, raised, muted, WHITE];
  const accentText = nudge(p.accent, dark, (c) => lightest.every((s) => contrast(c, s) >= 4.5));
  note("Accent text", p.accent, accentText, "darkened so small accent text passes 4.5:1 on light backgrounds");

  const stone = nudge(mix(dark, page, 0.35), dark, (c) => lightest.every((s) => contrast(c, s) >= 4.5));

  return {
    colors: {
      dark,
      page,
      raised,
      muted,
      accent: p.accent.toUpperCase(),
      accentHi,
      accentMid: onDark,
      accentLo,
      accentText,
      accentLine: mix(p.accent, dark, 0.15),
      stone,
      rule: mix(page, dark, 0.1),
      secondary: p.secondary.toUpperCase(),
      white: WHITE,
    },
    fixes,
  };
}

const RADIUS: Record<Corners, number> = { sharp: 0.15, soft: 0.6, round: 1 };

export function themeFromKit(kit: BrandKit): StudioTheme {
  const style = kit.visual.style ?? inferStyle(kit);
  // Gloss is part of the glass style; every other style draws the accent flat.
  const finish = style === "glass" ? (kit.finish ?? "flat") : "flat";
  const { colors, fixes } = buildColors(kit.visual.palette, finish);
  return {
    colors,
    style,
    finish,
    radius: styleRadius(style, RADIUS[kit.visual.corners] ?? 1),
    baseRadius: RADIUS[kit.visual.corners] ?? 1,
    fonts: {
      display: kit.visual.display.family,
      displayWeight: kit.visual.display.weight || 700,
      upper: kit.visual.display.uppercase,
      body: kit.visual.body.family,
    },
    logo: kit.logo ? { src: kit.logo.src, darkSrc: kit.logo.darkSrc, onDark: kit.logo.onDark } : null,
    fixes,
  };
}
