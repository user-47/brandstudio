import { normalizeColor, saturation } from "@/lib/color";
import type { ColorCandidate, FontCandidate } from "./types";

/**
 * Pulls colour and font candidates out of stylesheets, Tailwind configs and theme files. It
 * doesn't decide what the brand colours are; it ranks evidence so the extractor (Claude) picks
 * from real values and can say where each came from.
 */

/** Framework defaults that say nothing about the brand (Tailwind's palette, its internals, WordPress presets). */
const NOISE_VAR =
  /^--(tw-|wp--preset--color--(black|white|cyan|vivid|pale|luminous|light-green|very)|color-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white)(-\d+)?$|bs-(blue|indigo|purple|pink|red|orange|yellow|green|teal|cyan|gray|white|black)(-|$))/;

const GENERIC_FONTS = new Set([
  "sans-serif", "serif", "monospace", "cursive", "fantasy", "system-ui", "ui-sans-serif", "ui-serif", "ui-monospace", "ui-rounded",
  "-apple-system", "blinkmacsystemfont", "segoe ui", "roboto", "helvetica neue", "helvetica", "arial", "noto sans", "liberation sans",
  "apple color emoji", "segoe ui emoji", "segoe ui symbol", "noto color emoji", "inherit", "initial", "unset", "times new roman", "times",
  "courier new", "courier", "menlo", "monaco", "consolas", "sfmono-regular", "georgia", "verdana", "tahoma",
  "fontawesome", "font awesome 5 free", "font awesome 6 free", "font awesome 5 brands", "dashicons", "icomoon", "swiper-icons", "slick", "eicons",
]);

export class Evidence {
  private colors = new Map<string, { score: number; count: number; contexts: Set<string> }>();
  private fonts = new Map<string, { score: number; count: number; sources: Set<string> }>();
  /** Display spelling of each font, as first seen. */
  private names = new Map<string, string>();

  addColor(raw: string, context: string, weight: number) {
    const hex = normalizeColor(raw);
    if (!hex) return;
    const e = this.colors.get(hex) ?? { score: 0, count: 0, contexts: new Set<string>() };
    e.score += weight;
    e.count += 1;
    if (e.contexts.size < 6) e.contexts.add(context);
    this.colors.set(hex, e);
  }

  addFont(raw: string, source: string, weight: number) {
    const family = cleanFamily(raw);
    if (!family) return;
    const key = family.toLowerCase();
    const e = this.fonts.get(key) ?? { score: 0, count: 0, sources: new Set<string>() };
    e.score += weight;
    e.count += 1;
    if (e.sources.size < 6) e.sources.add(source);
    this.fonts.set(key, e);
    if (!this.names.has(key)) this.names.set(key, family);
  }

  /** Adds another source's evidence, scaled (repo tokens are worth more than a site's compiled CSS). */
  merge(other: Evidence, weight = 1) {
    for (const [hex, e] of other.colors) {
      const cur = this.colors.get(hex) ?? { score: 0, count: 0, contexts: new Set<string>() };
      cur.score += e.score * weight;
      cur.count += e.count;
      for (const c of e.contexts) if (cur.contexts.size < 6) cur.contexts.add(c);
      this.colors.set(hex, cur);
    }
    for (const [key, e] of other.fonts) {
      const cur = this.fonts.get(key) ?? { score: 0, count: 0, sources: new Set<string>() };
      cur.score += e.score * weight;
      cur.count += e.count;
      for (const s of e.sources) if (cur.sources.size < 6) cur.sources.add(s);
      this.fonts.set(key, cur);
      if (!this.names.has(key)) this.names.set(key, other.names.get(key) ?? key);
    }
  }

  topColors(n = 36): ColorCandidate[] {
    return [...this.colors.entries()]
      .map(([hex, e]) => ({ hex, score: Math.round(e.score * (1 + saturation(hex) * 0.5)), count: e.count, contexts: [...e.contexts] }))
      .sort((a, b) => b.score - a.score)
      .slice(0, n);
  }

  topFonts(n = 12): FontCandidate[] {
    return [...this.fonts.entries()]
      .map(([key, e]) => ({ family: this.names.get(key) ?? key, score: e.score, count: e.count, sources: [...e.sources] }))
      .sort((a, b) => b.score - a.score)
      .slice(0, n);
  }
}

/** First real family in a font-family list ("'Outfit', system-ui, sans-serif" → "Outfit"). */
export function cleanFamily(list: string): string | null {
  for (const part of list.split(",")) {
    const f = part
      .trim()
      .replace(/^["']|["']$/g, "")
      .replace(/!important$/, "")
      .trim();
    if (!f || f.startsWith("var(") || f.startsWith("--") || GENERIC_FONTS.has(f.toLowerCase())) continue;
    // next/font generates names like "__Outfit_a1b2c3" and "__Outfit_Fallback_a1b2c3".
    const nf = f.match(/^__([A-Za-z0-9_]+?)_(?:Fallback_)?[0-9a-f]{6}$/);
    if (nf) return nf[1].replace(/_/g, " ");
    // Real family names only: no weights ("500"), stray quotes or emoji/symbol fonts.
    if (/fallback|emoji|symbol/i.test(f) || f.length > 40 || !/^[A-Za-z][A-Za-z0-9 \-]*$/.test(f)) continue;
    return f;
  }
  return null;
}

const COLOR_VALUE = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\)/g;

/** Weight for a CSS property: backgrounds and text colours say more than borders and shadows. */
const PROP_WEIGHT: Record<string, number> = {
  "background-color": 2,
  background: 2,
  color: 2,
  fill: 1.5,
  "border-color": 0.6,
  border: 0.6,
  "box-shadow": 0.2,
  "text-shadow": 0.2,
  outline: 0.3,
};

export function analyzeCss(css: string, ev: Evidence, origin: string) {
  const text = css.length > 1_500_000 ? css.slice(0, 1_500_000) : css;

  // Custom properties: the strongest signal (design tokens).
  for (const m of text.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)/g)) {
    const [, name, value] = m;
    if (NOISE_VAR.test(name)) continue;
    const v = value.trim();
    if (normalizeColor(v)) ev.addColor(v, `${name} (${origin})`, /primary|brand|accent|main|secondary|background|foreground|text|ink|base/i.test(name) ? 8 : 5);
    else if (/font|family|heading|display|body|sans|serif/i.test(name) && !/weight|size|feature|variation|style|stretch|leading|tracking|line-height/i.test(name) && !v.startsWith("var(")) {
      const fam = cleanFamily(v);
      if (fam) ev.addFont(fam, `${name} (${origin})`, 6);
    }
  }

  // Declarations: property: …colour…
  for (const m of text.matchAll(/(^|[;{\s])([a-z-]+)\s*:\s*([^;{}]+)/g)) {
    const prop = m[2];
    const value = m[3];
    if (prop.startsWith("--")) continue;
    if (prop === "font-family") {
      const fam = cleanFamily(value);
      if (fam) ev.addFont(fam, `font-family (${origin})`, 1);
      continue;
    }
    const w = PROP_WEIGHT[prop];
    if (!w) continue;
    for (const c of value.match(COLOR_VALUE) ?? []) ev.addColor(c, `${prop} (${origin})`, w);
  }

  for (const m of text.matchAll(/@font-face\s*{[^}]*font-family\s*:\s*([^;}]+)/g)) ev.addFont(m[1], `@font-face (${origin})`, 4);
}

/** Families requested from Google Fonts or Adobe Fonts links. */
export function fontsFromLinks(hrefs: string[], ev: Evidence) {
  for (const href of hrefs) {
    if (/fonts\.googleapis\.com/.test(href)) {
      for (const m of href.matchAll(/family=([^&:]+)/g)) ev.addFont(decodeURIComponent(m[1].replace(/\+/g, " ")), "Google Fonts link", 10);
    }
  }
}

/** Colours and fonts in a Tailwind config, theme.json or tokens file (as text; never executed). */
export function analyzeConfig(text: string, ev: Evidence, origin: string) {
  for (const m of text.matchAll(/["']?([\w-]+)["']?\s*:\s*["'](#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\))["']/g)) {
    ev.addColor(m[2], `${m[1]} (${origin})`, /primary|brand|accent|main|secondary|background|foreground|ink/i.test(m[1]) ? 9 : 6);
  }
  // theme.json: { "slug": "primary", "color": "#…" }
  for (const m of text.matchAll(/"slug"\s*:\s*"([\w-]+)"[^}]*?"color"\s*:\s*"([^"]+)"/g)) ev.addColor(m[2], `${m[1]} (${origin})`, 9);
  for (const m of text.matchAll(/font(?:Family|-family|s)?["']?\s*:\s*\{?[^\]}]*?\[\s*["']([^"']+)["']/g)) ev.addFont(m[1], `font config (${origin})`, 8);
  for (const m of text.matchAll(/"fontFamily"\s*:\s*"([^"]+)"/g)) ev.addFont(m[1], `fontFamily (${origin})`, 8);
  // next/font/google imports: import { Outfit, DM_Sans } from "next/font/google"
  for (const m of text.matchAll(/import\s*\{([^}]+)\}\s*from\s*["']next\/font\/google["']/g)) {
    for (const name of m[1].split(",")) {
      const n = name.trim().split(/\s+as\s+/)[0];
      if (n) ev.addFont(n.replace(/_/g, " "), `next/font/google (${origin})`, 14);
    }
  }
}
