import localFont from "next/font/local";

/**
 * Bundled heading typefaces for the studio's variety font sets (lib/studio/fonts.ts), plus DM Sans
 * for the app's own interface. Latin subset, from Google Fonts, all under the SIL Open Font
 * License. Bundled rather than fetched at build so a Google hiccup can't fail a deploy.
 */
export const fraunces = localFont({ variable: "--font-studio-fraunces", src: [{ path: "./fonts/fraunces-latin-500-700.woff2", weight: "500 700", style: "normal" }], display: "swap" });
export const cormorant = localFont({ variable: "--font-studio-cormorant", src: [{ path: "./fonts/cormorant-garamond-latin-500-700.woff2", weight: "500 700", style: "normal" }], display: "swap" });
export const dmSans = localFont({ variable: "--font-ui", src: [{ path: "./fonts/dm-sans-latin-500-700.woff2", weight: "400 700", style: "normal" }], display: "swap" });
export const montserrat = localFont({ variable: "--font-studio-montserrat", src: [{ path: "./fonts/montserrat-latin-500-700.woff2", weight: "500 700", style: "normal" }], display: "swap" });
export const playfair = localFont({ variable: "--font-studio-playfair", src: [{ path: "./fonts/playfair-display-latin-500-700.woff2", weight: "500 700", style: "normal" }], display: "swap" });
/** DM Serif Display only has a Regular; declaring it for 400–700 stops a smeared fake bold. */
export const dmSerif = localFont({ variable: "--font-studio-dmserif", src: [{ path: "./fonts/dm-serif-display-latin-400.woff2", weight: "400 700", style: "normal" }], display: "swap" });

export const studioFontVars = [fraunces, cormorant, dmSans, montserrat, playfair, dmSerif].map((f) => f.variable).join(" ");
