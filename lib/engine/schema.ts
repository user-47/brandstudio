import { z } from "zod";

/** The formats the engine can write. Pick any combination per idea. */
export const FORMAT_OPTIONS = [
  { id: "carousel", label: "Carousel", hint: "Instagram carousel slides, ready for the Carousel studio" },
  { id: "reel", label: "Reel / TikTok", hint: "15–35s script: shots, on-screen text, voiceover" },
  { id: "youtube", label: "YouTube", hint: "Title, thumbnail text and description" },
  { id: "linkedin", label: "LinkedIn", hint: "A post written for LinkedIn" },
  { id: "pinterest", label: "Pinterest", hint: "Pin title and description" },
  { id: "newsletter", label: "Newsletter", hint: "Subject line and a short blurb" },
] as const;

export type FormatId = (typeof FORMAT_OPTIONS)[number]["id"];
export const FORMAT_IDS = FORMAT_OPTIONS.map((f) => f.id) as [FormatId, ...FormatId[]];

/** Instagram formats come with a caption and hashtags. */
export const needsCaption = (formats: readonly FormatId[]) => formats.includes("carousel") || formats.includes("reel");

/**
 * Slides are flat (not a union) so each one maps straight onto a studio carousel slide:
 *  cover    → eyebrow, title, body = subtitle
 *  text     → eyebrow, title = heading, body
 *  question → title = question, body = answer
 *  end      → title = headline, body, cta
 */
/** Layouts the engine can ask for. Cover layouts end in "-cover"; the rest are text-slide layouts. */
export const SLIDE_LAYOUTS = ["photo-cover", "type-cover", "framed-cover", "standard", "number", "quote", "stat", "split", "checklist", "plans"] as const;

export const SlideSchema = z.object({
  kind: z.enum(["cover", "text", "question", "end"]),
  layout: z
    .enum(SLIDE_LAYOUTS)
    .describe(
      "How the slide is laid out. cover: photo-cover (title over a photo), type-cover (huge title on colour, no photo), framed-cover (photo in a frame, title below). " +
        "text: standard (label, headline, text), number (the eyebrow's number set huge; eyebrow must contain it, e.g. 'Tip 03'), quote (title is the quote, body is who said it), " +
        "stat (title is one short figure like '72%' or '3×', body explains it), split (a photo across the top; needs photoIdea), checklist (body is 3–6 short lines, each a row), " +
        "plans (body is 2–4 lines, each an option; the last is the recommended one). question and end: standard.",
    ),
  eyebrow: z.string().describe("Small uppercase label, max 24 characters. Empty for question/end slides."),
  title: z.string().describe("Cover: 2–5 word title. Text: heading. Question: the question. End: short headline."),
  body: z.string().describe("Cover: one-line subtitle. Text: body; start a line with '- ' for a bullet. Question: the answer. End: one or two lines."),
  cta: z.string().describe("End slide only: the button text, e.g. 'Save this'. Empty otherwise."),
  photoIdea: z.string().describe("The real photo or video that should go on this slide, described so we can find or shoot it. Empty if the slide is text-only."),
});

const base = {
  name: z.string().describe("Short working name for this piece of content, 2–6 words."),
  angle: z.string().describe("One sentence: the take that makes this worth saving."),
  pillar: z.string().describe("The slug of the content pillar this fits best."),
  hooks: z.array(z.string()).describe("Three alternative opening lines (cover title, first line or first 2 seconds), best first."),
  checkBeforePosting: z
    .array(z.string())
    .describe("Facts to verify (rules, prices, dates) and details only we know that the content assumes. Each item is a question or instruction for us."),
  brandNotes: z.array(z.string()).describe("Two or three notes on design and filming choices that follow the brand guidelines."),
};

const sections = {
  carousel: z.object({ slides: z.array(SlideSchema) }),
  caption: z.string().describe("Instagram caption, with line breaks. Ends with one CTA."),
  hashtags: z.array(z.string()).describe("5–10 hashtags without the # sign, a mix of niche and broad."),
  reel: z.object({
    title: z.string(),
    beats: z.array(
      z.object({
        seconds: z.string().describe("Time range, e.g. '0–2s'."),
        onScreen: z.string().describe("Text or shot shown on screen."),
        voiceover: z.string().describe("What we say. Empty if it's text-only."),
      }),
    ),
    audioIdea: z.string(),
  }),
  youtube: z.object({
    title: z.string().describe("YouTube video or Short title."),
    thumbnailText: z.string().describe("3–4 words, max 2 lines, for the thumbnail."),
    description: z.string().describe("The first 2–3 lines of the description: what it's about and the CTA."),
  }),
  linkedin: z.object({
    post: z.string().describe("The full LinkedIn post, with line breaks."),
    hashtags: z.array(z.string()).describe("0–3 hashtags without the # sign."),
  }),
  pinterest: z.object({ title: z.string(), description: z.string() }),
  newsletter: z.object({ subject: z.string(), blurb: z.string().describe("2–4 sentences for the newsletter.") }),
};

/** A stored content pack: every format is optional, since each idea only asks for some. */
export const ContentPackSchema = z.object({
  ...base,
  name: base.name.optional(),
  // Packs saved before layouts existed have none; they open with the standard layouts.
  carousel: z.object({ slides: z.array(SlideSchema.extend({ layout: SlideSchema.shape.layout.optional() })), name: z.string().optional() }).optional(),
  caption: sections.caption.optional(),
  hashtags: sections.hashtags.optional(),
  reel: sections.reel.optional(),
  youtube: sections.youtube.extend({ description: z.string().optional() }).optional(),
  linkedin: sections.linkedin.optional(),
  pinterest: sections.pinterest.optional(),
  newsletter: sections.newsletter.optional(),
});

export type ContentPack = z.infer<typeof ContentPackSchema>;
export type PackSlide = NonNullable<ContentPack["carousel"]>["slides"][number];
export type SlideLayout = (typeof SLIDE_LAYOUTS)[number];

/** The exact shape to ask the model for: the base fields plus only the chosen formats, all required. Pillars come from the brand. */
export function requestSchema(formats: readonly FormatId[], pillarSlugs: string[] = []) {
  return z.object({
    ...base,
    ...(pillarSlugs.length ? { pillar: z.enum(pillarSlugs as [string, ...string[]]) } : {}),
    ...(formats.includes("carousel") ? { carousel: sections.carousel } : {}),
    ...(needsCaption(formats) ? { caption: sections.caption, hashtags: sections.hashtags } : {}),
    ...(formats.includes("reel") ? { reel: sections.reel } : {}),
    ...(formats.includes("youtube") ? { youtube: sections.youtube } : {}),
    ...(formats.includes("linkedin") ? { linkedin: sections.linkedin } : {}),
    ...(formats.includes("pinterest") ? { pinterest: sections.pinterest } : {}),
    ...(formats.includes("newsletter") ? { newsletter: sections.newsletter } : {}),
  });
}

/** Display name for any pack, old or new. */
export const packName = (p: ContentPack) => p.name ?? p.carousel?.name ?? "Untitled idea";
