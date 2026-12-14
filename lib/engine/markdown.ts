import { packName, type ContentPack } from "./schema";

const tags = (h: string[]) => h.map((t) => `#${t.replace(/^#/, "")}`).join(" ");

/** A content pack as plain Markdown: used by the CLI script and the studio's "Copy all". Only the formats it has. */
export function packToMarkdown(idea: string, p: ContentPack): string {
  const out: string[] = [];
  out.push(`# ${packName(p)}`, "", `**Idea:** ${idea}`, `**Pillar:** ${p.pillar}`, `**Angle:** ${p.angle}`, "");
  out.push("## Hook options", ...p.hooks.map((h, i) => `${i + 1}. ${h}`), "");

  if (p.carousel) {
    out.push(`## Carousel (${p.carousel.slides.length} slides)`);
    p.carousel.slides.forEach((s, i) => {
      out.push("", `**${i + 1}. ${s.kind}**${s.eyebrow ? ` · _${s.eyebrow}_` : ""}`, `> **${s.title}**`);
      if (s.body) out.push(...s.body.split("\n").map((l) => `> ${l}`));
      if (s.cta) out.push(`> [${s.cta}]`);
      if (s.photoIdea) out.push(`📷 ${s.photoIdea}`);
    });
    out.push("");
  }

  if (p.caption) out.push("## Caption", p.caption, "", tags(p.hashtags ?? []), "");

  if (p.reel) {
    out.push(`## Reel: ${p.reel.title}`, "| Time | On screen | Voiceover |", "|---|---|---|");
    for (const b of p.reel.beats) out.push(`| ${b.seconds} | ${b.onScreen} | ${b.voiceover || "–"} |`);
    out.push("", `Audio: ${p.reel.audioIdea}`, "");
  }

  if (p.youtube) {
    out.push("## YouTube", `**Title:** ${p.youtube.title}`, `**Thumbnail:** ${p.youtube.thumbnailText}`);
    if (p.youtube.description) out.push("", p.youtube.description);
    out.push("");
  }
  if (p.linkedin) out.push("## LinkedIn", p.linkedin.post, "", tags(p.linkedin.hashtags), "");
  if (p.pinterest) out.push("## Pinterest", `**${p.pinterest.title}**`, p.pinterest.description, "");
  if (p.newsletter) out.push("## Newsletter", `**Subject:** ${p.newsletter.subject}`, p.newsletter.blurb, "");

  out.push("## Check before posting", ...p.checkBeforePosting.map((c) => `- [ ] ${c}`), "");
  out.push("## Design notes", ...p.brandNotes.map((n) => `- ${n}`));
  return out.join("\n");
}
