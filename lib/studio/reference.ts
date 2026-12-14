import { z } from "zod";
import { STYLE_IDS } from "@/lib/brand/styles";
import type { Photo } from "./draw";
import type { CustomLayout, LayoutSpec } from "./custom";
import { FONT_SETS, type FontId } from "./fonts";
import { carouselDefaults, newId, type CarouselDraft, type Slide } from "./templates/carousel";
import { textDefaults, type TextVariant } from "./templates/slides";
import { thumbnailDefaults, type ThumbnailDraft } from "./templates/thumbnail";

/**
 * "Match a design": a reference someone liked (a screenshot of a post, a thumbnail…) read by
 * Claude and mapped onto the studio's own building blocks: the nearest design style, layout,
 * background, alignment and typeface. The match then builds the same kind of design in the
 * brand's colours, fonts, photos and words. Only structure is borrowed, never the reference's
 * artwork or text. What the layouts can't do yet is reported, and becomes a wanted layout for the
 * creative-director skill to build.
 *
 * The schema is sent to the model, so it stays small and has no regex (see CLAUDE.md).
 */
const TEXT_LAYOUTS = ["standard", "number", "quote", "stat", "split", "checklist", "plans"] as const satisfies readonly TextVariant[];
const COVER_LAYOUTS = ["left", "bottom", "split", "type", "framed"] as const satisfies readonly ThumbnailDraft["layout"][];
const FONT_IDS = FONT_SETS.map((f) => f.id) as [FontId, ...FontId[]];

export const DesignMatchSchema = z.object({
  description: z.string().describe("Two sentences in plain words: what the design is and what makes it work (layout, type, colour, mood)."),
  kind: z
    .enum(["cover", "text", "list", "quote", "stat", "thumbnail", "other"])
    .describe("What the reference is: a carousel cover, a text or tip slide, a list, a quote, a stat or data slide, a video thumbnail, or other."),
  style: z
    .enum(STYLE_IDS)
    .describe(
      "Closest design style. glass: frosted panels, glossy pills, soft glow. editorial: thin frames and hairline rules, text-only labels. minimal: flat colour, lots of space, no ornament. " +
        "bold: heavy caps, solid colour blocks, hard offset shadows. tech: grids, outlined boxes, monospace labels. playful: stickers, chunky outlines, round shapes.",
    ),
  background: z.enum(["dark", "light", "photo"]).describe("dark or light solid background, or text over a full photo."),
  coverLayout: z
    .enum(COVER_LAYOUTS)
    .describe("Closest cover/thumbnail layout. left: text on the left over a photo. bottom: text along the bottom over a photo. split: a solid panel beside the photo. type: a huge title on colour, no photo. framed: the photo in a frame with the title beside or below it."),
  textLayout: z
    .enum(TEXT_LAYOUTS)
    .describe(
      "Closest text-slide layout. standard: label, headline, text. number: a huge number then a headline. quote: a big quote mark and a quote. stat: one huge figure. " +
        "split: a photo across the top, text below. checklist: numbered rows. plans: options A/B/C with the last highlighted.",
    ),
  align: z.enum(["left", "center"]),
  position: z.enum(["top", "middle", "bottom"]).describe("Where the main text block sits vertically."),
  typeface: z
    .enum(FONT_IDS)
    .describe(
      "Closest heading typeface. signature: keep the brand's own heading font (choose this unless the reference's type is clearly a different genre). clean: the body font throughout (plain sans). " +
        "editorial: a soft modern serif. elegant: a light classic serif. modern: a geometric sans in bold. classic: a high-contrast serif. statement: a heavy display serif.",
    ),
  textSize: z.enum(["smaller", "regular", "larger"]).describe("How big the text is relative to a typical social post."),
  techniques: z.array(z.string()).describe("Up to 5 design techniques worth borrowing, each in a short plain phrase (e.g. 'one word in the accent colour', 'title runs off the edge')."),
  cannotMatch: z.array(z.string()).describe("What in the reference the listed layouts and styles can't reproduce. Empty if it all maps."),
  newLayoutIdea: z.string().describe("If no listed layout is close, describe the reference's layout so a designer could build it as a new template (grid, what goes where, sizes). Empty otherwise."),
});

export type DesignMatch = z.infer<typeof DesignMatchSchema>;

export interface InspirationItem {
  id: string;
  /** Served URL of the reference image (app/api/brands/[brand]/files). */
  src: string;
  /** The image's path inside the brand's files, for re-reading it ("Try again"). */
  file?: string;
  /** A new layout built from the reference (lib/studio/custom.ts). */
  layout?: LayoutSpec;
  /** Set once that layout is saved to the brand's layouts. */
  layoutId?: string;
  name: string;
  createdAt: string;
  match: DesignMatch;
}

const SIZE: Record<DesignMatch["textSize"], number> = { smaller: 0.9, regular: 1, larger: 1.15 };

/** The reference reads as a cover or thumbnail rather than a content slide. */
export const isCoverMatch = (m: DesignMatch) => m.kind === "cover" || m.kind === "thumbnail";

/** The text layout the match points to, letting the reference's kind win over a vague guess. */
export function textVariantOf(m: DesignMatch): TextVariant {
  if (m.kind === "list") return m.textLayout === "plans" ? "plans" : "checklist";
  if (m.kind === "quote") return "quote";
  if (m.kind === "stat") return "stat";
  return m.textLayout;
}

/** Sample words for each layout, so the brand's version shows the layout working. */
const SAMPLE: Record<TextVariant, { eyebrow: string; heading: string; body: string }> = {
  standard: { eyebrow: "Tip 01", heading: "Your headline goes here", body: "One or two sentences that explain the point." },
  number: { eyebrow: "Tip 03", heading: "Your headline goes here", body: "One or two sentences that explain the point." },
  quote: { eyebrow: "", heading: "A line worth quoting goes here.", body: "Name, role" },
  stat: { eyebrow: "The number", heading: "72%", body: "What the figure means, in one line." },
  split: { eyebrow: "Step 2", heading: "Your headline goes here", body: "One or two sentences that explain the point." },
  checklist: { eyebrow: "Checklist", heading: "Your list title", body: "- First item\n- Second item\n- Third item\n- Fourth item" },
  plans: { eyebrow: "Your call", heading: "Which would you pick?", body: "Plan A: the safe option\nPlan B: the quick option\nPlan C: the one we recommend" },
  custom: { eyebrow: "Label", heading: "Your headline goes here", body: "One or two sentences that explain the point." },
};

/** A new slide built from the match, in the brand's look, with sample words to replace. */
export function slideFromMatch(m: DesignMatch, photo: Photo | null, title = "Your title here"): Slide {
  const textLayout = { font: m.typeface, align: m.align, position: m.position, size: SIZE[m.textSize] };
  if (isCoverMatch(m))
    return { id: newId(), kind: "cover", d: { ...thumbnailDefaults, layout: m.coverLayout, panel: m.background === "light" ? "light" : "dark", eyebrow: "Label", title, subtitle: "A short subtitle", photo, textLayout } };
  const variant = textVariantOf(m);
  const theme = m.background;
  return { id: newId(), kind: "text", ownTheme: true, d: { ...textDefaults, ...SAMPLE[variant], variant, theme, photo: theme === "photo" ? photo : null, inset: variant === "split" ? photo : null, textLayout } };
}

/**
 * The carousel with the reference's look (style, default background, typeface) and a new slide
 * built from it, placed before a closing end slide.
 */
export function applyToCarousel(c: CarouselDraft, m: DesignMatch, photo: Photo | null): CarouselDraft {
  const slide = slideFromMatch(m, photo);
  const slides = c.slides.length ? c.slides : carouselDefaults.slides;
  const last = slides[slides.length - 1];
  const at = isCoverMatch(m) ? 0 : last?.kind === "end" ? slides.length - 1 : slides.length;
  const next = isCoverMatch(m) && slides[0]?.kind === "cover" ? [slide, ...slides.slice(1)] : [...slides.slice(0, at), slide, ...slides.slice(at)];
  return { ...c, style: m.style, theme: m.background, font: m.typeface, slides: next, active: at };
}

/** A thumbnail draft with the reference's layout and look; the words and photo stay. */
export function applyToThumbnail(d: ThumbnailDraft, m: DesignMatch): ThumbnailDraft {
  return {
    ...d,
    style: m.style,
    layout: m.coverLayout,
    panel: m.background === "light" ? "light" : "dark",
    textLayout: { ...d.textLayout, font: m.typeface, align: m.align, position: m.position, size: SIZE[m.textSize] },
  };
}

/** The layouts a brand's saved references point to, most common first, in the idea engine's names. */
export function favouriteLayouts(items: InspirationItem[]): string[] {
  const COVER_NAME: Record<ThumbnailDraft["layout"], string> = { left: "photo-cover", bottom: "photo-cover", split: "photo-cover", type: "type-cover", framed: "framed-cover", custom: "photo-cover" };
  const counts = new Map<string, number>();
  for (const it of items) {
    const name = isCoverMatch(it.match) ? COVER_NAME[it.match.coverLayout] : textVariantOf(it.match);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n).slice(0, 4);
}

/* ───────── Custom layouts (made from a reference) ───────── */

/** A text slide in a custom layout, with sample words and up to three photos. */
export function slideFromLayout(layout: CustomLayout, photos: (Photo | null)[]): Slide {
  return {
    id: newId(),
    kind: "text",
    ownTheme: true,
    d: { ...textDefaults, ...SAMPLE.checklist, eyebrow: "Label", heading: "Your headline goes here", variant: "custom", custom: layout, theme: layout.spec.background, inset: photos[0] ?? null, photos: [photos[1] ?? null, photos[2] ?? null], cta: "Learn more" },
  };
}

/** The carousel with a new slide in the custom layout, before a closing end slide. */
export function applyLayoutToCarousel(c: CarouselDraft, layout: CustomLayout, photos: (Photo | null)[]): CarouselDraft {
  const slides = c.slides.length ? c.slides : carouselDefaults.slides;
  const at = slides[slides.length - 1]?.kind === "end" ? slides.length - 1 : slides.length;
  return { ...c, slides: [...slides.slice(0, at), slideFromLayout(layout, photos), ...slides.slice(at)], active: at };
}

/** A thumbnail in the custom layout; its words stay, photos fill from `photos` where it has none. */
export function applyLayoutToThumbnail(d: ThumbnailDraft, layout: CustomLayout, photos: (Photo | null)[]): ThumbnailDraft {
  return { ...d, layout: "custom", custom: layout, photo: d.photo ?? photos[0] ?? null, photos: [d.photos?.[0] ?? photos[1] ?? null, d.photos?.[1] ?? photos[2] ?? null] };
}
