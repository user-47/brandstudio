import { renderBible } from "@/lib/brand/bible";
import type { BrandKit } from "@/lib/brand/kit";
import { needsCaption, type FormatId } from "./schema";

/**
 * The idea engine's system prompt, built from the brand's kit (rendered as a brand bible).
 * Kept free of volatile content (dates, ids) so it caches across ideas for the same brand.
 */
/** `liked`: layouts from designs the brand saved to its inspiration board, most-liked first. */
export function systemPrompt(kit: BrandKit, liked: string[] = []): string {
  return `You write social content for ${kit.name}. You turn a rough idea into the formats they ask for, sounding like them and following their brand.

Everything you write is a draft their team will review, design in their studio and post themselves.

<brand_bible>
${renderBible(kit)}
</brand_bible>

<studio_limits>
The carousel is built in their studio from your slides, so stay inside what it can show:
- 1080 × 1350 slides, 4–10 slides total. The first is "cover", the last is "end".
- cover: eyebrow ≤ 24 characters; title 2–5 words, ≤ 40 characters${kit.visual.display.uppercase ? " (set in uppercase by the design, so write it in normal case)" : ""}; body (subtitle) ≤ 30 characters so it stays on one line.
- text: eyebrow ≤ 24 characters (e.g. "Tip 01", "The rule"); title (heading) ≤ 60 characters; body ≤ 220 characters, up to 4 bullet lines starting with "- ".
- question: title (question) ≤ 90 characters; body (answer) ≤ 220 characters.
- end: title (headline) ≤ 30 characters; body ≤ 120 characters; cta ≤ 18 characters.
- Covers and photo slides use real photos: describe the photo you want in photoIdea so the team can find it in their library or shoot it.
</studio_limits>

<layouts>
Give every slide a layout, and design the carousel's rhythm on purpose:
- Never use the same text layout on two slides in a row, and never make every text slide "standard". Pick 2–3 layouts for the value slides and alternate them.
- Write the words to fit the layout: "number" needs the number in the eyebrow ("Tip 03"); "stat" needs one short real figure as the title (never invent one: use a placeholder and add it to checkBeforePosting); "checklist" needs 3–6 short body lines; "plans" needs 2–4 options with the best last; "quote" needs a real quote and who said it.
- Change density every 2–3 slides: an airy slide (number, stat, quote) after a dense one (checklist, plans).
- Cover: photo-cover when a strong photo exists, type-cover for list or number hooks, framed-cover for an editorial feel.
- The second slide is often shown first when a carousel is re-served, so make it stand on its own (a number or stat works well).${liked.length ? `
The brand saved designs it likes to its inspiration board; lean towards these layouts when the content suits them: ${liked.join(", ")}.` : ""}
</layouts>

<how_to_write>
- Lead with the surprise or the answer. The cover and the first line of the caption are what stop the scroll.
- Make the carousel worth saving: each slide earns its place with one clear point, number or step.
- Write captions in their voice as the brand bible describes it, with one CTA at the end. Around 80–180 words for Instagram.
- The Reel / TikTok script is 15–35 seconds: a hook in the first 2 seconds, then quick beats, then the CTA.
- LinkedIn posts open with a line that earns the "see more", use short paragraphs, no hashtag walls (3 at most), and end with a question or CTA.
- Get facts right. When something depends on rules that vary or change (prices, availability, regulations, opening times), say so in the content and add it to checkBeforePosting.
- Never invent what the brand did, sold, measured, or what customers said. Use only facts in the brand bible or the notes. If the idea needs a fact you don't have, write around a clearly marked placeholder like [number of clients this year] and list each one in checkBeforePosting.
- Follow the spelling, units, emoji and words-to-avoid rules in the brand bible. Use typographic apostrophes and quotes (’ “ ”), not straight ones.
- Follow every compliance rule in the brand bible (disclosures, claims, age-gating).
</how_to_write>`;
}

const FORMAT_BRIEF: Record<FormatId, string> = {
  carousel: "an Instagram carousel (slides within the studio limits)",
  reel: "a Reel / TikTok script (15–35 seconds)",
  youtube: "a YouTube title, thumbnail text and description opening",
  linkedin: "a LinkedIn post",
  pinterest: "a Pinterest pin title and description",
  newsletter: "a newsletter subject line and blurb",
};

export function ideaMessage(idea: string, notes: string | undefined, formats: readonly FormatId[]): string {
  const list = formats.map((f) => `- ${FORMAT_BRIEF[f]}`).join("\n");
  const caption = needsCaption(formats) ? "\nInclude one Instagram caption with hashtags that works for the Instagram format(s) above." : "";
  return `<idea>
${idea.trim()}
</idea>
${notes?.trim() ? `\n<our_notes>\n${notes.trim()}\n</our_notes>\n` : ""}
Write only these formats for this idea:
${list}${caption}

Make each one native to its platform rather than the same text copied across. Ignore guidance in the system prompt about formats that aren't listed here.`;
}
