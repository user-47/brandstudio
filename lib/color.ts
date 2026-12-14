/** Colour maths shared by the theme builder, the canvas engine and the kit editor. */

export type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const rgbToHex = ([r, g, b]: RGB) =>
  "#" + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("").toUpperCase();

export const rgba = (hex: string, alpha: number) => `rgba(${hexToRgb(hex).join(",")},${alpha})`;

/** "r g b" channels, for rgb(var(--x-rgb) / alpha) in CSS. */
export const channels = (hex: string) => hexToRgb(hex).join(" ");

/** Mix colour a over b at `alpha` (what you see when a is drawn at that opacity). */
export function over(a: string, alpha: number, b: string): RGB {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return [ar * alpha + br * (1 - alpha), ag * alpha + bg * (1 - alpha), ab * alpha + bb * (1 - alpha)];
}

/** a mixed toward b by t (0 = a, 1 = b), as hex. */
export const mix = (a: string, b: string, t: number) => rgbToHex(over(b, t, a));

export function luminance([r, g, b]: RGB) {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export const lum = (hex: string) => luminance(hexToRgb(hex));

export function contrast(a: RGB | string, b: RGB | string) {
  const la = luminance(typeof a === "string" ? hexToRgb(a) : a);
  const lb = luminance(typeof b === "string" ? hexToRgb(b) : b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * Smallest step of `color` toward `toward` that passes `test`, so the brand colour moves as
 * little as possible. Returns the colour unchanged if it already passes.
 */
export function nudge(color: string, toward: string, test: (c: string) => boolean): string {
  if (test(color)) return color.toUpperCase();
  for (let t = 0.02; t <= 1.0001; t += 0.02) {
    const c = mix(color, toward, t);
    if (test(c)) return c;
  }
  return toward.toUpperCase();
}

export const isHex = (s: string) => /^#[0-9a-fA-F]{6}$/.test(s);

function hslToRgb(h: number, s: number, l: number): RGB {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

function oklchToRgb(L: number, C: number, H: number): RGB {
  const hr = (H * Math.PI) / 180;
  const a = C * Math.cos(hr);
  const b = C * Math.sin(hr);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  const gam = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  return lin.map((v) => Math.min(1, Math.max(0, gam(v))) * 255) as RGB;
}

const num = (v: string, scale = 1) => (v.endsWith("%") ? (parseFloat(v) / 100) * scale : parseFloat(v));
const opaque = (alpha: string | undefined) => alpha === undefined || num(alpha) >= 0.8;

/**
 * Normalises a CSS colour to #AABBCC, or null for anything translucent or unreadable.
 * Understands hex, rgb(), hsl(), oklch() and the bare "222 47% 11%" HSL channels that
 * shadcn-style design systems put in custom properties.
 */
export function normalizeColor(raw: string): string | null {
  const s = raw.trim().toLowerCase();
  let h = s.match(/^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:[\s,/]+([\d.]+%?))?\s*\)$/) ?? s.match(/^([\d.]+)\s+([\d.]+)%\s+([\d.]+)%$/);
  if (h) return opaque(h[4]) ? rgbToHex(hslToRgb(Number(h[1]), Number(h[2]) / 100, Number(h[3]) / 100)) : null;
  h = s.match(/^oklch\(\s*([\d.]+%?)\s+([\d.]+%?)\s+([\d.]+)(?:deg)?(?:\s*\/\s*([\d.]+%?))?\s*\)$/);
  if (h) return opaque(h[4]) ? rgbToHex(oklchToRgb(num(h[1]), h[2].endsWith("%") ? num(h[2], 0.4) : Number(h[2]), Number(h[3]))) : null;
  let m = s.match(/^#([0-9a-f]{3})$/);
  if (m) return ("#" + m[1].replace(/./g, (c) => c + c)).toUpperCase();
  m = s.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/);
  if (m) return m[2] && parseInt(m[2], 16) < 200 ? null : ("#" + m[1]).toUpperCase();
  m = s.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/);
  if (m) {
    if (m[4] !== undefined) {
      const a = m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      if (a < 0.8) return null;
    }
    return rgbToHex([Number(m[1]), Number(m[2]), Number(m[3])]);
  }
  return null;
}

/** Saturation (HSL), 0–1: tells brand colours apart from greys. */
export function saturation(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return 0;
  return l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
}
