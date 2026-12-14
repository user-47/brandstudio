/**
 * Design styles: the visual language a brand's canvases are drawn in. Colours, fonts and logo
 * come from the kit; the style decides everything else (backgrounds, labels, cards, buttons,
 * dividers, photo frames, slide numbers), so two brands with similar palettes still look
 * unrelated. Templates and layouts are shared; only the drawing changes (lib/studio/style.ts).
 *
 * Pure data, safe to import on the server and in the extraction schema.
 */
export const STYLE_IDS = ["glass", "editorial", "minimal", "bold", "tech", "playful"] as const;
export type StyleId = (typeof STYLE_IDS)[number];

export const STYLES: { id: StyleId; label: string; hint: string }[] = [
  { id: "glass", label: "Soft glass", hint: "Frosted panels, glossy pills and a warm glow. Gentle and premium." },
  { id: "editorial", label: "Editorial", hint: "Magazine feel: a thin frame, hairline rules, text-only labels and underlined links." },
  { id: "minimal", label: "Minimal", hint: "Flat colour and space. Dot labels, solid buttons, no ornament." },
  { id: "bold", label: "Bold poster", hint: "An accent edge bar, solid blocks, heavy caps and hard offset shadows." },
  { id: "tech", label: "Tech grid", hint: "A faint grid, outlined boxes with corner ticks, monospace labels, progress bars." },
  { id: "playful", label: "Playful", hint: "Sticker labels, chunky outlines, offset shadows and round shapes." },
];

export const isStyleId = (v: unknown): v is StyleId => STYLE_IDS.includes(v as StyleId);

/** What the extractor is told about each style, so it can suggest one from the brand's site. */
export const STYLE_GUIDE =
  "Which canvas style fits the brand's look best. glass: soft, premium, warm (frosted glass, gloss, rounded). " +
  "editorial: refined, magazine-like, serif or literary, lots of rules and whitespace. minimal: clean, quiet, flat, Swiss. " +
  "bold: loud, high-contrast, poster-like, heavy type, sporty or streetwear. tech: software, SaaS, developer or data products. " +
  "playful: friendly, bright, fun, kids, food, consumer apps.";

/** Corner radius multiplier for a style, from the kit's corner setting. */
export function styleRadius(style: StyleId, kitRadius: number) {
  switch (style) {
    case "editorial":
    case "bold":
      return 0;
    case "tech":
      return Math.min(kitRadius, 0.25);
    case "minimal":
      return Math.min(kitRadius, 0.6);
    case "playful":
      return Math.max(kitRadius, 1);
    default:
      return kitRadius;
  }
}

/**
 * A style for kits saved before styles existed, guessed from the kit's own description of its
 * look. The kit editor shows the result, so a person can change it.
 */
export function inferStyle(kit: { finish?: string; visual: { feel: string; corners: string } }): StyleId {
  const feel = kit.visual.feel.toLowerCase();
  if (kit.finish === "gloss" || /glass|frosted|gloss/.test(feel)) return "glass";
  if (/\b(tech|saas|software|developer|startup|data|platform|app)\b/.test(feel)) return "tech";
  if (/playful|fun\b|bright|friendly|colou?rful|kids|whims/.test(feel)) return "playful";
  if (/bold|loud|high.contrast|poster|punchy|street|sport/.test(feel)) return "bold";
  if (/editorial|magazine|serif|literary|classic|elegant/.test(feel)) return "editorial";
  return kit.visual.corners === "sharp" ? "editorial" : "minimal";
}
