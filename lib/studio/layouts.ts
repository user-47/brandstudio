import type { Slide } from "./templates/carousel";
import { stripPlanLetter, type TextDraft, type TextVariant } from "./templates/slides";
import type { ThumbnailDraft } from "./templates/thumbnail";
import type { CustomLayout } from "./custom";

/**
 * Layout variety for whole carousels. `fits` says which text layouts suit a slide's words (a
 * big number needs a number in the label, a stat needs a short figure…). `dealLayouts` gives
 * every slide a layout that fits, avoiding the same layout twice in a row, which is the rhythm
 * the creative-director skill asks for. Words are never changed.
 */

const lines = (body: string) =>
  body
    .split("\n")
    .map((l) => l.trim().replace(/^[-•*]\s+/, ""))
    .filter(Boolean);

const PLAN_LINE = /^(plan\s+)?[a-d]\s*[).:–—-]/i;

/** The text layouts that make sense for this slide's words, "standard" first. */
export function fits(d: Pick<TextDraft, "eyebrow" | "heading" | "body" | "inset">): TextVariant[] {
  const ls = lines(d.body);
  const heading = d.heading.trim();
  const out: TextVariant[] = ["standard"];
  if (/\d/.test(d.eyebrow)) out.push("number");
  if (heading.length > 0 && heading.length <= 8 && /\d/.test(heading)) out.push("stat");
  // Quotes only when the words already read as one: a quoted headline, or a "— name" line.
  if (/^["“]/.test(heading) || (ls.length === 1 && /^[—–]/.test(d.body.trim()))) out.push("quote");
  if (ls.length >= 3 && ls.length <= 6 && ls.every((l) => l.length <= 80)) out.push("checklist");
  if (ls.length >= 2 && ls.length <= 4 && ls.every((l) => PLAN_LINE.test(l))) out.push("plans");
  if (d.inset) out.push("split");
  return out;
}

/**
 * Whether a layout chosen elsewhere (by the idea engine, a matched reference) can show these
 * words. Looser than `fits`: quote and split are taken on trust (split asks for a photo until one
 * is picked), and plans only needs 2–4 lines.
 */
export function suits(d: Pick<TextDraft, "eyebrow" | "heading" | "body" | "inset">, v: TextVariant): boolean {
  if (v === "standard" || v === "quote" || v === "split") return true;
  if (v === "plans") {
    const n = lines(d.body).map(stripPlanLetter).filter(Boolean).length;
    return n >= 2 && n <= 4;
  }
  return fits(d).includes(v);
}

export type CoverLayout = ThumbnailDraft["layout"];
/** Cover layouts worth dealing: with a photo, photo-led or framed; without one, type only. */
const coverFits = (d: ThumbnailDraft): CoverLayout[] => (d.photo ? ["bottom", "framed", "type"] : ["type"]);

/** Random pick from `options`, preferring anything but `avoid` and weighting away from "standard". */
function pick<T extends string>(options: T[], avoid: T | undefined, rand: () => number): T {
  const pool = options.length > 1 ? options.filter((o) => o !== avoid) : options;
  const weighted = pool.flatMap((o) => (o === "standard" ? [o] : [o, o]));
  return weighted[Math.floor(rand() * weighted.length) % weighted.length];
}

/**
 * New layouts for every cover and text slide, chosen from what fits their words, never repeating
 * a layout on consecutive text slides. The brand's own layouts (`customs`) join the mix for text
 * slides. Other slides are untouched.
 */
export function dealLayouts(slides: Slide[], rand: () => number = Math.random, customs: CustomLayout[] = []): Slide[] {
  let prev: string | undefined;
  const byId = new Map(customs.map((l) => [`custom:${l.id}`, l]));
  return slides.map((s) => {
    if (s.kind === "cover") {
      const layout = pick(coverFits(s.d), s.d.layout, rand);
      return { ...s, d: { ...s.d, layout, custom: undefined } };
    }
    if (s.kind !== "text") return s;
    const choice = pick<string>([...fits(s.d), ...byId.keys()], prev, rand);
    prev = choice;
    const l = byId.get(choice);
    return l ? { ...s, d: { ...s.d, variant: "custom" as const, custom: l } } : { ...s, d: { ...s.d, variant: choice as TextVariant } };
  });
}
