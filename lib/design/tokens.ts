/**
 * Brand Studio's own interface tokens: the app chrome (menus, panels, buttons). Deliberately
 * neutral, so each client's brand, drawn on the canvas from its kit, is what stands out.
 * Brand colours never live here; see lib/brand/theme.ts.
 *
 * Variable names (espresso, linen, champagne…) are kept from TNC Studio so the ported
 * components keep their Tailwind classes; read them as roles: espresso = dark chrome,
 * linen = page, champagne = interface accent.
 */

/* ───────── Palette (raw colours) ───────── */
export const palette = {
  espresso: "#18181B", // Deep Espresso — text, dark panels, photo shading
  ivory: "#F4F3F0", // Warm Ivory — page background
  paper: "#FBFAF8", // lifted ivory — raised surfaces
  taupe: "#E4E1DB", // Soft Taupe — supporting surfaces
  champagne: "#E2A93B", // the accent: buttons, rules, highlights; text only on dark
  champagneHi: "#F2CB7A", // gloss highlight
  champagneLo: "#C98D1E", // gloss shade
  antique: "#A57A2A", // Antique Bronze — lines and icons only (too light for small text)
  bronze: "#7A5310", // Antique Bronze, deepened so it passes AA as small text on every light surface
  stone: "#57534E", // secondary text
  rule: "#DEDAD3", // hairlines
  white: "#FFFFFF",
  alert: "#9E3B2F",
  ok: "#4F6B4A",
} as const;

export type PaletteName = keyof typeof palette;

/* ───────── Semantic roles: use these when choosing colours ───────── */
export const role = {
  page: palette.ivory,
  surface: palette.paper,
  surfaceMuted: palette.taupe,
  text: palette.espresso,
  textMuted: palette.stone,
  textAccent: palette.bronze,
  line: palette.rule,
  accent: palette.champagne,
  dark: palette.espresso,
  onDark: palette.white,
  onDarkAccent: palette.champagne,
} as const;

/** Lowest opacity allowed for text that's faded with Tailwind's /NN modifier (e.g. text-ink/75). */
export const minTextAlpha = {
  onLight: 0.7, // espresso text on ivory/paper/white
  onDark: 0.7, // white text on espresso
} as const;

/* ───────── Typography ───────── */
export const fonts = {
  display: { name: "DM Sans", css: "var(--font-ui)", fallback: "system-ui, sans-serif", weights: [400, 500, 600, 700] },
  body: { name: "DM Sans", css: "var(--font-ui)", fallback: "system-ui, sans-serif", weights: [400, 500, 600] },
} as const;

/* ───────── Shape ───────── */
export const radius = {
  card: 20, // photo cards, tiles, inputs' containers
  sheet: 24, // dialogs, larger cards
  panel: 32, // full-width bands (featured trip, newsletter, footer top)
  hero: 44, // hero bottom corners on desktop
  pill: 999,
} as const;

/* ───────── Materials ───────── */
export const gloss = {
  stops: [
    [0, palette.champagneHi],
    [0.55, palette.champagne],
    [1, palette.champagneLo],
  ] as const,
  highlight: 0.75, // white top-edge highlight opacity
} as const;

export const glass = {
  /** Frosted glass on light surfaces (header bar, panels). */
  light: { tint: palette.paper, tintAlpha: 0.78, border: 0.85, blur: 20 },
  /** Menus and dialogs: nearly solid, so busy content behind never shows through text. */
  sheet: { tint: palette.paper, tintAlpha: 1, blur: 24, backdrop: 0.45 },
  /** Smoked glass over photos and dark sections; dark enough for white text on any photo. */
  dark: { tint: palette.espresso, tintAlpha: 0.6, border: 0.24, blur: 18 },
} as const;

/**
 * Photo shading. Text on photos always sits on an espresso scrim; these are the minimum strengths
 * that keep white text at AA on bright photos (checked again at runtime in the studio).
 */
export const scrim = {
  behindText: 0.78, // darkest point of a gradient behind text
  header: 0.6, // top-of-photo shade behind the navigation
  wash: 0.66, // flat wash when a whole card sits on a photo
} as const;

export const shadow = {
  soft: "0 30px 60px -36px",
  card: "0 18px 40px -24px",
  tile: "0 16px 30px -20px",
  alpha: 0.45,
} as const;

/* ───────── Helpers ───────── */
export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** "r g b" channels, for rgb(var(--x-rgb) / alpha) in CSS. */
export const channels = (hex: string) => hexToRgb(hex).join(" ");

export const rgba = (hex: string, alpha: number) => `rgba(${hexToRgb(hex).join(",")},${alpha})`;

/** Mix colour a over b at `alpha` (what you see when a is drawn at that opacity). */
export function over(a: string, alpha: number, b: string): [number, number, number] {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return [ar * alpha + br * (1 - alpha), ag * alpha + bg * (1 - alpha), ab * alpha + bb * (1 - alpha)];
}

export function luminance([r, g, b]: [number, number, number]) {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrast(a: [number, number, number] | string, b: [number, number, number] | string) {
  const la = luminance(typeof a === "string" ? hexToRgb(a) : a);
  const lb = luminance(typeof b === "string" ? hexToRgb(b) : b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
