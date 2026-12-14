/**
 * The studio's font sets: a heading typeface paired with the brand's body font. "Brand" (the
 * default) is the pairing from the brand kit, loaded from Google Fonts at runtime and exposed as
 * --font-display-face / --font-body-face by the brand layout. The others are bundled typefaces
 * for variety in social graphics (app/studio-fonts.ts).
 */
export type FontId = "signature" | "clean" | "editorial" | "elegant" | "modern" | "classic" | "statement";

export const FONT_SETS: { id: FontId; label: string; hint: string; display: string; body: string }[] = [
  { id: "signature", label: "Brand", hint: "The brand kit's fonts", display: "--font-display-face", body: "--font-body-face" },
  { id: "clean", label: "Clean", hint: "Body font throughout", display: "--font-body-face", body: "--font-body-face" },
  { id: "editorial", label: "Editorial", hint: "Fraunces serif", display: "--font-studio-fraunces", body: "--font-body-face" },
  { id: "elegant", label: "Elegant", hint: "Cormorant Garamond", display: "--font-studio-cormorant", body: "--font-body-face" },
  { id: "modern", label: "Modern", hint: "Montserrat", display: "--font-studio-montserrat", body: "--font-body-face" },
  { id: "classic", label: "Classic", hint: "Playfair Display", display: "--font-studio-playfair", body: "--font-body-face" },
  { id: "statement", label: "Statement", hint: "DM Serif Display", display: "--font-studio-dmserif", body: "--font-body-face" },
];

export const DEFAULT_FONT: FontId = "signature";
export const isFontId = (v: unknown): v is FontId => FONT_SETS.some((f) => f.id === v);
