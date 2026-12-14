import { z } from "zod";
import { STYLE_GUIDE, STYLE_IDS } from "./styles";

/**
 * The Brand Kit: everything the studio knows about one brand. It replaces what TNC kept in
 * code (BRAND.md, content/brand/voice.md, content/pillars, lib/design/tokens.ts), so adding a
 * brand never needs a code change.
 *
 * Two halves:
 *  - `KitDraftSchema` is what the extractor (Claude) writes from the crawled sources.
 *  - `BrandKitSchema` adds what the app owns: id, sources, logo files, timestamps.
 * Every string field the model writes has a description, because those descriptions are the
 * extraction instructions (they're sent as the JSON schema).
 */

/**
 * No regex here: the schema is sent to the model as a structured-output grammar, and a pattern
 * makes that grammar too large. Hex values are checked and normalised in code after extraction
 * (lib/extract/brand.ts) and when a kit is saved (BrandKitSchema below).
 */
const hex = z.string().describe("6-digit hex colour like #1A2B3C, copied exactly from the colour candidates.");
const strictHex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex colour like #1A2B3C");

export const PillarSchema = z.object({
  slug: z.string().describe("kebab-case id, e.g. 'travel-tips'"),
  title: z.string().describe("2–4 words"),
  description: z.string().describe("One sentence: what posts in this pillar cover and why the audience cares."),
});

export const OfferingSchema = z.object({
  name: z.string(),
  description: z.string().describe("One or two sentences, using the brand's own facts only."),
  url: z.string().describe("Page URL on their site, or empty."),
});

/** Claim/render text for an offering; blank rows produce no claim. */
export function offeringText(offering: { name: string; description: string }): string {
  const name = offering.name.trim();
  const description = offering.description.trim();
  if (name && description) return `${name}: ${description}`;
  return name || description;
}

export const ColorSchema = z.object({
  hex,
  name: z.string().describe("A short human name, e.g. 'Deep Espresso', 'Signal Orange'."),
  role: z
    .enum(["dark", "light", "accent", "secondary", "neutral"])
    .describe(
      "dark: text and dark panels. light: page background. accent: the signature highlight (buttons, rules). secondary: a second brand colour. neutral: supporting surface or line colour.",
    ),
  evidence: z.string().describe("Where it was found, e.g. '--color-primary in globals.css', 'button background on 9 pages'."),
});

export const FontSchema = z.object({
  family: z.string().describe("A Google Fonts family name the studio can load, e.g. 'Outfit', 'DM Sans', 'Playfair Display'."),
  weight: z.number().int().describe("Weight for this role, e.g. 700 for poster titles, 400 for body."),
  original: z.string().describe("The font the brand actually uses if it differs (a paid or custom font), else empty."),
  uppercase: z.boolean().describe("Display only: do their headings use all caps? Always false for body."),
});

export const NoteSchema = z.object({
  field: z.string().describe("Which part of the kit this is about, e.g. 'voice', 'palette', 'fonts', 'audience'."),
  confidence: z.enum(["high", "medium", "low"]),
  note: z.string().describe("What was inferred or guessed and what a human should check or add."),
});

/** Where a fact came from. Kept app-side: the extraction model never has to fill this in. */
export const SourceRefSchema = z.object({
  kind: z.enum(["website", "repo", "captions", "notes", "manual"]),
  url: z.string().optional(),
  path: z.string().optional(),
  label: z.string().optional(),
  quote: z.string().optional(),
});

/** A factual statement the studio may reuse, with its evidence and review state. */
export const ClaimSchema = z.object({
  id: z.string(),
  kind: z.enum(["fact", "offering", "proof", "compliance", "voice"]),
  text: z.string(),
  sources: z.array(SourceRefSchema).default([]),
  /** True when the exact text was located in the source corpus. A human still approves it. */
  supported: z.boolean().default(false),
  status: z.enum(["proposed", "approved", "rejected"]).default("proposed"),
  expiresAt: z.string().optional(),
});

/** A deterministic check against the source material (verbatim quotes, palette candidates…). */
export const EvidenceSchema = z.object({
  id: z.string(),
  field: z.string(),
  status: z.enum(["verified", "needs_review"]),
  note: z.string(),
  sources: z.array(SourceRefSchema).default([]),
});

export const KIT_SCHEMA_VERSION = 1;

/**
 * Extraction runs as two calls in parallel (one schema this size compiles to a structured-output
 * grammar the API rejects as too large): who they are and how they sound, and how they look.
 */
export const VoiceDraftSchema = z.object({
  name: z.string().describe("The brand name as they write it."),
  handles: z.array(z.string()).describe("Social handles found, e.g. '@brand' or 'instagram.com/brand'. Empty if none."),
  identity: z.object({
    oneLiner: z.string().describe("What they are, in under 15 words, in plain words."),
    whatTheyDo: z.string().describe("2–4 sentences: what they do, for whom, and what makes them different. Facts from the sources only."),
    offerings: z.array(OfferingSchema).describe("Products, services or content lines. Up to 10."),
    audience: z.string().describe("2–3 sentences: who they talk to, what those people want, and what they don't have time for."),
    location: z.string().describe("Where they're based or serve, if stated. Empty if not."),
    proofPoints: z.array(z.string()).describe("Verifiable facts from the sources: years in business, numbers, awards, press, partners. Quote, don't embellish."),
  }),
  voice: z.object({
    summary: z.string().describe("One sentence on how they sound."),
    speaker: z.string().describe("Who's talking and how: e.g. 'we (the founders, Ana and Joe)', 'I (Dr. Lee)', 'the brand in first-person plural'."),
    weAre: z.array(z.string()).describe("4–6 traits, each with a concrete hint, e.g. 'Practical: numbers, times, steps'."),
    weAreNot: z.array(z.string()).describe("The matching 4–6 things they avoid, same order as weAre."),
    styleRules: z.array(z.string()).describe("Concrete writing rules visible in their copy: sentence length, structure, humour, formality, jargon level."),
    wordsUse: z.array(z.string()).describe("Words and phrases they actually use."),
    wordsAvoid: z.array(z.string()).describe("Words that would sound off-brand for them (hype, clichés, or terms that clash with their tone)."),
    emoji: z.string().describe("Emoji policy, e.g. 'none', 'a few, at line ends', with examples if they use them."),
    spelling: z.enum(["US", "UK", "Canadian", "Australian", "other"]).describe("Spelling convention, judged from their copy."),
    units: z.string().describe("Units and formats they use, e.g. 'metric, 24-hour time', 'USD prices'. Empty if unclear."),
    ctas: z.array(z.string()).describe("Calls to action that fit them: ones from the site plus social versions, 3–6."),
    sampleLines: z.array(z.string()).describe("6–12 verbatim lines from their site that best show their voice. Exact quotes only."),
  }),
  pillars: z.array(PillarSchema).describe("4–6 content pillars that fit what they do and what their audience wants to save and share."),
  rules: z.object({
    truth: z.array(z.string()).describe("What must never be invented for this brand (prices, results, claims, testimonials…), and facts that change and need checking."),
    compliance: z.array(z.string()).describe("Legal or industry rules that apply, e.g. health claims, financial disclaimers, #ad labelling, alcohol age-gating. Empty if none apply."),
    avoid: z.array(z.string()).describe("Topics, competitors or framings to stay away from, if the sources suggest any."),
  }),
  platforms: z.array(z.string()).describe("Platforms they're on or should be on, e.g. instagram, tiktok, linkedin, youtube, pinterest, newsletter."),
  notes: z.array(NoteSchema).describe("Everything about identity and voice that was guessed or is uncertain, and what a human should add (e.g. 'paste 10 real captions to tune the voice')."),
});

export const LookDraftSchema = z.object({
  visual: z.object({
    palette: z
      .array(ColorSchema)
      .describe("3–7 brand colours chosen from the candidates (never invent a hex). Exactly one 'dark', one 'light' and one 'accent'."),
    display: FontSchema.describe("Headings and poster titles."),
    body: FontSchema.describe("Body text."),
    feel: z.string().describe("2–3 sentences on the look: e.g. 'minimal, lots of white, sharp corners, bold sans headlines'."),
    photography: z.string().describe("What their imagery looks like and should look like: real people vs product shots, light, colour, framing."),
    corners: z.enum(["sharp", "soft", "round"]).describe("Corner style of their buttons and cards."),
    style: z.enum(STYLE_IDS).describe(STYLE_GUIDE),
    logoUrl: z.string().describe("The best logo candidate src from the list given (prefer SVG, then wide PNG). Empty if none."),
  }),
  notes: z.array(NoteSchema).describe("Everything about colours, fonts and logo that was guessed or is uncertain."),
});

export const KitDraftSchema = VoiceDraftSchema.extend({ visual: LookDraftSchema.shape.visual });

export type KitDraft = z.infer<typeof KitDraftSchema>;
export type BrandColor = z.infer<typeof ColorSchema>;
export type Pillar = z.infer<typeof PillarSchema>;

export const SourcesSchema = z.object({
  website: z.string().optional(),
  repo: z.string().optional(),
  captions: z.string().optional(),
  notes: z.string().optional(),
  crawledAt: z.string().optional(),
  pages: z.array(z.string()).default([]),
  repoFiles: z.array(z.string()).default([]),
});

export const LogoSchema = z.object({
  /** Served path of the logo file (see app/api/brands/[brand]/files). */
  src: z.string(),
  /** On dark backgrounds: draw it white, as is, or use a separate upload. */
  onDark: z.enum(["white", "original", "custom"]).default("white"),
  darkSrc: z.string().optional(),
});

export const BrandKitSchema = KitDraftSchema.extend({
  visual: KitDraftSchema.shape.visual.extend({
    palette: z.array(ColorSchema.extend({ hex: strictHex })),
    /** Unset on kits saved before styles existed; the theme infers one (lib/brand/styles.ts). */
    style: z.enum(STYLE_IDS).optional(),
  }),
  id: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  /** App-owned storage version, for migrations. */
  schemaVersion: z.number().int().default(KIT_SCHEMA_VERSION),
  /** Monotonic revision, incremented by saveKit. */
  revision: z.number().int().default(1),
  sources: SourcesSchema,
  logo: LogoSchema.nullable().default(null),
  /** Accent material on canvas: "gloss" is a soft vertical gradient (TNC's champagne), "flat" is the plain colour. */
  finish: z.enum(["flat", "gloss"]).default("flat"),
  /** Real captions the brand pasted, the best teacher for voice. */
  captions: z.array(z.string()).default([]),
  /** The brand's own notes ("never mention price"), passed to the engine as-is. */
  brief: z.string().default(""),
  /** "approved" once a person has reviewed the kit; the studio works either way but nudges until then. */
  status: z.enum(["draft", "approved"]).default("draft"),
  /** Reusable factual statements and their review state. */
  claims: z.array(ClaimSchema).default([]),
  /** Deterministic checks recorded at extraction time. */
  evidence: z.array(EvidenceSchema).default([]),
});

export type BrandKit = z.infer<typeof BrandKitSchema>;
export type SourceRef = z.infer<typeof SourceRefSchema>;
export type BrandClaim = z.infer<typeof ClaimSchema>;
export type BrandEvidence = z.infer<typeof EvidenceSchema>;

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "brand";
