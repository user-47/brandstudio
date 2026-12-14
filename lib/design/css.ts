import { channels, fonts, glass, gloss, palette, radius, rgba, scrim, shadow } from "./tokens";

/**
 * Turns the tokens into CSS custom properties. app/layout.tsx injects this into <head>, and
 * app/globals.css maps the variables to Tailwind (bg-linen, text-bronze, rounded-card, …).
 * Variable names are kept stable so existing classes keep working.
 */
export function tokensCss(): string {
  const v: Record<string, string | number> = {
    // palette
    "--linen": palette.ivory,
    "--ivory": palette.ivory,
    "--paper": palette.paper,
    "--taupe": palette.taupe,
    "--ink": palette.espresso,
    "--espresso": palette.espresso,
    "--champagne": palette.champagne,
    "--champagne-hi": palette.champagneHi,
    "--champagne-lo": palette.champagneLo,
    "--bronze-light": palette.champagne,
    "--antique": palette.antique,
    "--bronze": palette.bronze,
    "--stone": palette.stone,
    "--rule": palette.rule,
    "--white": palette.white,
    "--alert": palette.alert,
    "--ok": palette.ok,
    "--espresso-rgb": channels(palette.espresso),
    "--paper-rgb": channels(palette.paper),
    // type
    "--display": `${fonts.display.css}, ${fonts.display.fallback}`,
    "--sans": `${fonts.body.css}, ${fonts.body.fallback}`,
    // shape
    "--r-card": `${radius.card}px`,
    "--r-sheet": `${radius.sheet}px`,
    "--r-panel": `${radius.panel}px`,
    "--r-hero": `${radius.hero}px`,
    // materials
    "--gloss": `linear-gradient(180deg, ${gloss.stops.map(([at, c]) => `${c} ${at * 100}%`).join(", ")})`,
    "--gloss-highlight": rgba(palette.white, gloss.highlight),
    "--glass-light": rgba(glass.light.tint, glass.light.tintAlpha),
    "--glass-light-border": rgba(palette.white, glass.light.border),
    "--glass-light-blur": `${glass.light.blur}px`,
    "--glass-sheet": rgba(glass.sheet.tint, glass.sheet.tintAlpha),
    "--glass-sheet-blur": `${glass.sheet.blur}px`,
    "--backdrop": rgba(palette.espresso, glass.sheet.backdrop),
    "--glass-dark": rgba(glass.dark.tint, glass.dark.tintAlpha),
    "--glass-dark-border": rgba(palette.white, glass.dark.border),
    "--glass-dark-blur": `${glass.dark.blur}px`,
    "--scrim-text": String(scrim.behindText),
    "--scrim-header": String(scrim.header),
    "--scrim-wash": String(scrim.wash),
    "--elev-soft": `${shadow.soft} ${rgba(palette.espresso, shadow.alpha)}`,
    "--elev-card": `${shadow.card} ${rgba(palette.espresso, shadow.alpha)}`,
    "--elev-tile": `${shadow.tile} ${rgba(palette.espresso, shadow.alpha)}`,
  };
  return `:root{${Object.entries(v)
    .map(([k, val]) => `${k}:${val}`)
    .join(";")}}`;
}
