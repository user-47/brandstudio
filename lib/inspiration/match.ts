import "server-only";
import { ask, type AskImage } from "@/lib/ai";
import type { BrandKit } from "@/lib/brand/kit";
import { DesignMatchSchema, type DesignMatch } from "@/lib/studio/reference";
import { LayoutSpecSchema, type LayoutSpec } from "@/lib/studio/custom";

const SYSTEM = `You are an art director for a social media design studio. Someone uploads a design they like (a carousel slide, a post, a thumbnail). You read its structure and map it onto the studio's own building blocks so the studio can make a design like it for their brand.

The studio has fixed layouts and six design styles, described in the output schema. Pick the closest of each. Judge structure, hierarchy and mood, not exact colours: the brand's own colours, fonts and photos will be used.

Rules:
- Describe what you see in plain words. Don't guess at things you can't see.
- Only structure is borrowed. Never transcribe the reference's text, logos or artwork into your answer beyond a few words needed to describe the layout.
- Be honest in cannotMatch about anything the layouts can't do (collages, hand-drawn elements, custom illustrations, 3D, specific effects).
- If the reference is not a design at all (a plain photo, a screenshot of an app, something unreadable), say so in description and pick the closest options anyway.`;

/** Reads a reference design and maps it onto the studio's layouts and styles. */
export async function matchDesign(kit: BrandKit, image: AskImage, opts: { signal?: AbortSignal } = {}): Promise<DesignMatch> {
  return ask({
    schema: DesignMatchSchema,
    system: SYSTEM,
    images: [image],
    user: `Map this design onto the studio's layouts and styles. It will be rebuilt for ${kit.name}, whose look is: ${kit.visual.feel}`,
    effort: "medium",
    title: `Brand Studio: match a design (${kit.name})`,
    signal: opts.signal,
  });
}

const LAYOUT_SYSTEM = `You are a layout designer for a social media design studio. Someone uploads a design they like. You rebuild its layout as a spec: a list of blocks placed on the canvas, which the studio draws in their own brand (their colours, fonts, logo, photos and design style).

How the spec works:
- Coordinates are percentages of the canvas: x and w of the width, y and h of the height. Measure them from the reference.
- Blocks are drawn in order. Put photos and shapes first, then rules, then text, so text sits on top.
- Words come from the post's own fields, never from the reference: eyebrow (a short label), title (the headline or a big figure), subtitle (the first line of the text), body (the text), list (one row per line of text), cta (a button), handle (their @handle). Use each text role at most once.
- photo blocks show the brand's photos 1, 2 and 3. Use several for collages, grids and before/after; tilt them with rotate for a scattered look.
- shape blocks are solid colour fields (accent, dark, light, secondary); rule blocks are lines; logo is the brand logo.
- Text can sit on shapes or photos; the studio adds shading or a panel if it would be hard to read.
- Keep text boxes inside 6–94% across and 7–88% down (the platforms cover the edges). Give text boxes realistic room: a title box must hold 2–3 lines at its size.

Copy the reference's structure faithfully: where things sit, how big they are relative to each other, the crops, the colour blocking, the rhythm. Do not invent decoration the reference doesn't have.`;

/** Rebuilds a reference's layout as a spec the studio can draw. `note`: what to change from a previous attempt. */
export async function designLayout(kit: BrandKit, image: AskImage, opts: { note?: string; signal?: AbortSignal } = {}): Promise<LayoutSpec> {
  const note = opts.note?.trim() ? `\n\nA previous attempt missed. The user says: ${opts.note.trim()}` : "";
  return ask({
    schema: LayoutSpecSchema,
    system: LAYOUT_SYSTEM,
    images: [image],
    user: `Rebuild this design's layout as a spec for ${kit.name}.${note}`,
    effort: "high",
    title: `Brand Studio: layout from a design (${kit.name})`,
    signal: opts.signal,
  });
}
