import { offeringText, type BrandClaim, type BrandKit } from "./kit";
import { preferredStatus } from "./claims";
import { themeFromKit } from "./theme";

/**
 * The Brand Kit as a Markdown brand bible: what the idea engine reads (the role BRAND.md and
 * voice.md played for TNC), and what "Export brand bible" downloads.
 * Kept deterministic (no dates or ids) so the engine's prompt caches between ideas.
 */
export function renderBible(k: BrandKit): string {
  const t = themeFromKit(k);
  const list = (xs: string[]) => (xs.length ? xs.map((x) => `- ${x}`).join("\n") : "- (none)");
  const claimStatus = new Map<string, BrandClaim["status"]>();
  for (const c of k.claims) {
    const key = `${c.kind}|${c.text.trim()}`;
    const previous = claimStatus.get(key);
    claimStatus.set(key, previous ? preferredStatus(previous, c.status) : c.status);
  }
  const claimKinds = new Set(k.claims.map((c) => c.kind));
  // Claim-backed text is usable only after a person approves it. Kits without a claim registry
  // stay silent on those fields until a save backfills the registry and a reviewer approves it.
  const keep = (text: string, kind: BrandClaim["kind"]) => {
    if (!claimKinds.has(kind)) return false;
    return claimStatus.get(`${kind}|${text.trim()}`) === "approved";
  };
  const out: string[] = [];
  out.push(`# ${k.name}: brand bible`, "");
  if (k.handles.length) out.push(`Handles: ${k.handles.join(", ")}`, "");

  out.push("## 1. Who they are", "");
  if (keep(k.identity.oneLiner, "fact")) out.push(k.identity.oneLiner);
  if (keep(k.identity.whatTheyDo, "fact")) out.push("", k.identity.whatTheyDo);
  out.push("");
  if (k.identity.location) out.push(`**Based in / serving:** ${k.identity.location}`, "");
  const offerings = k.identity.offerings.filter((o) => {
    const text = offeringText(o);
    return Boolean(text) && keep(text, "offering");
  });
  if (offerings.length) {
    out.push("**Offerings**", "");
    for (const o of offerings) {
      const name = o.name.trim();
      const description = o.description.trim();
      const label = name && description ? `**${name}**: ${description}` : name ? `**${name}**` : description;
      out.push(`- ${label}${o.url ? ` (${o.url})` : ""}`);
    }
    out.push("");
  }
  const proof = k.identity.proofPoints.filter((p) => keep(p, "proof"));
  if (proof.length) out.push("**Proof points (verified facts, quote as written)**", "", list(proof), "");

  out.push("## 2. Who they talk to", "", k.identity.audience, "");

  const v = k.voice;
  out.push("## 3. Voice", "", v.summary, "", `**Speaker:** ${v.speaker}`, "");
  out.push("| They are | They're not |", "|---|---|");
  const rows = Math.max(v.weAre.length, v.weAreNot.length);
  for (let i = 0; i < rows; i++) out.push(`| ${v.weAre[i] ?? ""} | ${v.weAreNot[i] ?? ""} |`);
  out.push("", "**Style rules**", "", list(v.styleRules), "");
  out.push(`**Use:** ${v.wordsUse.join(", ") || "(none)"}`, "", `**Avoid:** ${v.wordsAvoid.join(", ") || "(none)"}`, "");
  out.push(`**Emoji:** ${v.emoji}`, "", `**Spelling:** ${v.spelling}${v.units ? `; ${v.units}` : ""}`, "");
  out.push("**CTAs (pick one per post)**", "", list(v.ctas), "");
  out.push("**How they sound (verbatim lines from their site)**", "", list(v.sampleLines.map((l) => `“${l}”`)), "");
  if (k.captions.length) {
    out.push("**Real captions they've posted (the best guide to their social voice)**", "");
    k.captions.forEach((c, i) => out.push(`<caption ${i + 1}>`, c, `</caption ${i + 1}>`, ""));
  }

  out.push("## 4. Content pillars", "");
  for (const p of k.pillars) out.push(`- **${p.title}** (\`${p.slug}\`): ${p.description}`);
  out.push("");

  out.push("## 5. Truth and compliance", "", "**Never invent**", "", list(k.rules.truth), "");
  // Compliance rules are constraints, so they always apply; their claim rows still control review/export.
  const compliance = k.rules.compliance;
  if (compliance.length) out.push("**Compliance**", "", list(compliance), "");
  if (k.rules.avoid.length) out.push("**Stay away from**", "", list(k.rules.avoid), "");
  if (k.brief.trim()) out.push("**From the brand team (follow these)**", "", k.brief.trim(), "");

  const c = t.colors;
  out.push("## 6. Look", "", k.visual.feel, "", `**Photography:** ${k.visual.photography}`, "");
  out.push("**Palette**", "", "| Colour | Hex | Role |", "|---|---|---|");
  for (const p of k.visual.palette) out.push(`| ${p.name} | ${p.hex} | ${p.role} |`);
  out.push(
    "",
    `Studio colours: dark ${c.dark}, page ${c.page}, accent ${c.accent} (accent text on light ${c.accentText}).`,
    `Headings: ${k.visual.display.family} ${k.visual.display.weight}${k.visual.display.uppercase ? ", uppercase" : ""}. Body: ${k.visual.body.family}.`,
    `Design style: ${t.style}. Corners: ${k.visual.corners}. Finish: ${t.finish}.`,
    "",
  );
  if (k.platforms.length) out.push(`**Platforms:** ${k.platforms.join(", ")}`, "");
  return out.join("\n");
}
