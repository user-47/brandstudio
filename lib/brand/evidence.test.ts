import { describe, expect, it } from "vitest";
import type { SourceBundle } from "@/lib/ingest/types";
import { applyEvidenceReview, buildEvidence, evidenceInputs, findSupport, isCandidateColor, markEvidenceStale, verifySampleLines } from "./evidence";
import type { BrandKit, KitDraft } from "./kit";

const bundle: SourceBundle = {
  website: {
    url: "https://acme.test",
    siteName: "Acme",
    themeColor: "",
    socials: [],
    skipped: [],
    structured: [],
    pages: [
      {
        url: "https://acme.test/about",
        title: "About Acme",
        description: "",
        headings: ["Built for the long haul"],
        text: "Acme has repaired 1,200 bikes since 2018. We believe in practical, honest advice.",
      },
    ],
  },
  repo: { url: "https://github.com/acme/site", description: "", homepage: "", tree: [], files: [{ path: "brand.md", content: "We say clients, not customers." }] },
  colors: [
    { hex: "#101820", score: 10, count: 4, contexts: ["token"] },
    { hex: "#F5F1E8", score: 8, count: 3, contexts: ["background"] },
    { hex: "#E4572E", score: 6, count: 2, contexts: ["button"] },
  ],
  fonts: [],
  logos: [],
  images: [],
  captions: "Real caption: bring your bike in before the snow.",
  notes: "Never quote a repair price without checking.",
  warnings: [],
};

const draft = {
  name: "Acme",
  handles: [],
  identity: {
    oneLiner: "Acme repairs bikes.",
    whatTheyDo: "Acme repairs bikes.",
    offerings: [{ name: "Tune-up", description: "A careful safety check.", url: "https://acme.test/tune-up" }],
    audience: "Commuters",
    location: "Calgary",
    proofPoints: ["Acme has repaired 1,200 bikes since 2018.", "Voted best in the city"],
  },
  voice: {
    summary: "Plain",
    speaker: "we",
    weAre: [],
    weAreNot: [],
    styleRules: [],
    wordsUse: [],
    wordsAvoid: [],
    emoji: "none",
    spelling: "Canadian",
    units: "",
    ctas: [],
    sampleLines: ["We believe in practical, honest advice.", "A line nobody said"],
  },
  pillars: [],
  rules: { truth: [], compliance: ["We say clients, not customers."], avoid: [] },
  platforms: [],
  notes: [],
  visual: {
    palette: [
      { hex: "#101820", name: "Ink", role: "dark", evidence: "token" },
      { hex: "#123456", name: "Invented", role: "accent", evidence: "made up" },
    ],
    display: { family: "DM Sans", weight: 700, original: "", uppercase: false },
    body: { family: "DM Sans", weight: 400, original: "", uppercase: false },
    feel: "",
    photography: "",
    corners: "soft",
    style: "minimal",
    logoUrl: "",
  },
} as KitDraft;

describe("evidence", () => {
  it("finds exact source text across pages, repo files, captions and notes", () => {
    expect(findSupport("  We believe in practical, honest advice. ", bundle)[0]?.url).toBe("https://acme.test/about");
    expect(findSupport("We say clients, not customers.", bundle)[0]?.path).toBe("brand.md");
    expect(findSupport("bring your bike in before the snow", bundle)[0]?.kind).toBe("captions");
    expect(findSupport("never quote a repair price", bundle)[0]?.kind).toBe("notes");
    expect(findSupport("a claim with no source", bundle)).toEqual([]);
  });

  it("does not stitch matches across source field boundaries", () => {
    const b: SourceBundle = {
      ...bundle,
      website: {
        ...bundle.website!,
        pages: [{
          url: "https://acme.test/split",
          title: "Acme",
          description: "Repairs bikes",
          headings: ["Same day"],
          text: "Calgary",
        }],
      },
    };
    expect(findSupport("Acme repairs bikes", b)).toEqual([]);
    expect(findSupport("Repairs bikes Same day", b)).toEqual([]);
    expect(findSupport("Same day Calgary", b)).toEqual([]);
    expect(findSupport("Acme", b)).toHaveLength(1);
    expect(findSupport("Repairs bikes", b)).toHaveLength(1);
    expect(findSupport("Same day", b)).toHaveLength(1);
    expect(findSupport("Calgary", b)).toHaveLength(1);
    expect(verifySampleLines(["Acme repairs bikes"], b).lines).toEqual([]);
  });

  it("does not match a short claim inside another word", () => {
    const b: SourceBundle = {
      ...bundle,
      website: {
        ...bundle.website!,
        pages: [{ url: "https://acme.test/cart", title: "Cart", description: "", headings: [], text: "We started the cart program." }],
      },
    };
    expect(findSupport("art", b)).toEqual([]);
    expect(findSupport("start", b)).toEqual([]);
    expect(findSupport("cart", b)).toHaveLength(1);
  });

  it("treats accented letters as part of a word", () => {
    const b: SourceBundle = {
      ...bundle,
      website: {
        ...bundle.website!,
        pages: [{ url: "https://acme.test/cafe", title: "Café", description: "", headings: [], text: "Le café ouvre à 8h." }],
      },
    };
    expect(findSupport("caf", b)).toEqual([]);
    expect(findSupport("café", b)).toHaveLength(1);
    expect(findSupport("café ouvre", b)).toHaveLength(1);
  });

  it("treats combining marks as part of a word", () => {
    const b: SourceBundle = {
      ...bundle,
      website: {
        ...bundle.website!,
        pages: [{ url: "https://acme.test/hindi", title: "Hindi", description: "", headings: [], text: "कि works" }],
      },
    };
    expect(findSupport("क", b)).toEqual([]);
    expect(findSupport("कि", b)).toHaveLength(1);
  });

  it("does not match across connector punctuation or intra-number separators", () => {
    const b: SourceBundle = {
      ...bundle,
      website: {
        ...bundle.website!,
        pages: [{ url: "https://acme.test/numbers", title: "Numbers", description: "", headings: [], text: "art_work 1,200 bikes" }],
      },
    };
    expect(findSupport("art", b)).toEqual([]);
    expect(findSupport("200", b)).toEqual([]);
    expect(findSupport("1,200", b)).toHaveLength(1);
  });

  const withText = (text: string): SourceBundle => ({
    ...bundle,
    website: {
      ...bundle.website!,
      pages: [{ url: "https://acme.test/probe", title: "Probe", description: "", headings: [], text }],
    },
  });

  it("ignores invisible format characters when matching words", () => {
    for (const char of [0x200b, 0x00ad, 0x200d, 0x200c, 0x200e, 0x200f, 0x2060].map((cp) => String.fromCharCode(cp))) {
      const b = withText(`art${char}work`);
      expect(findSupport("art", b)).toEqual([]);
      expect(findSupport("artwork", b)).toHaveLength(1);
    }
  });

  it("normalizes after stripping invisible format characters", () => {
    const b = withText(`a${String.fromCharCode(0x200b, 0x0301)}`);
    expect(findSupport("á", b)).toHaveLength(1);
    expect(findSupport(`a${String.fromCharCode(0x0301)}`, b)).toHaveLength(1);
  });

  it("does not match short numeric claims inside locale-formatted numbers", () => {
    const separators = [" ", "'", ".", ",", ":", "/", "-", ...[0x00a0, 0x202f, 0x066c, 0x066b].map((cp) => String.fromCharCode(cp))];
    for (const separator of separators) {
      const b = withText(`1${separator}200 bikes`);
      expect(findSupport("200", b)).toEqual([]);
      expect(findSupport("200 bikes", b)).toEqual([]);
      expect(findSupport(`1${separator}200 bikes`, b)).toHaveLength(1);
    }
  });

  it("does not treat a four-digit year plus a count as one number", () => {
    expect(findSupport("200", withText("2018 200 bikes"))).toHaveLength(1);
    expect(findSupport("200 bikes", withText("2018 200 bikes"))).toHaveLength(1);
    expect(findSupport("200", withText("123 200 bikes"))).toEqual([]);
    expect(findSupport("200", withText("1234 200 bikes"))).toHaveLength(1);
  });

  it("allows standalone 4+ digit numbers next to shorter groups", () => {
    expect(findSupport("2000", withText("1 2000"))).toHaveLength(1);
    expect(findSupport("2018", withText("200 2018 bikes"))).toHaveLength(1);
    expect(findSupport("200", withText("200 2018 bikes"))).toHaveLength(1);
  });

  it("rejects proper substrings of Indian-grouped numbers", () => {
    const indian = withText("12 34 567");
    expect(findSupport("12", indian)).toEqual([]);
    expect(findSupport("34", indian)).toEqual([]);
    expect(findSupport("34 567", indian)).toEqual([]);
    expect(findSupport("12 34 567", indian)).toHaveLength(1);
    const mixed = withText("1 23 456");
    expect(findSupport("23 456", mixed)).toEqual([]);
    expect(findSupport("1 23 456", mixed)).toHaveLength(1);
    const westernIndian = withText("123 45 678");
    expect(findSupport("45 678", westernIndian)).toEqual([]);
  });

  it("does not treat digits inside alphanumeric tokens as thousands groups", () => {
    expect(findSupport("200", withText("a1 200"))).toHaveLength(1);
    expect(findSupport("200abc", withText("1 200abc"))).toHaveLength(1);
    expect(findSupport("200", withText("200 000abc"))).toHaveLength(1);
    expect(findSupport("200", withText("200 000.5"))).toEqual([]);
  });

  it("removes sample lines that are not verbatim source quotes", () => {
    const result = verifySampleLines(draft.voice.sampleLines, bundle);
    expect(result.lines).toEqual(["We believe in practical, honest advice."]);
    expect(result.evidence.map((e) => e.status)).toEqual(["verified", "needs_review"]);
    expect(result.notes[0].field).toBe("voice.sampleLines");
  });

  it("indexes kept sample evidence against the filtered array", () => {
    const b: SourceBundle = {
      ...bundle,
      website: {
        ...bundle.website!,
        pages: [{ url: "https://acme.test/lines", title: "Lines", description: "", headings: [], text: "First line\nSecond line" }],
      },
    };
    const result = verifySampleLines(["First line", "not in source", "Second line"], b);
    expect(result.lines).toEqual(["First line", "Second line"]);
    expect(result.evidence.filter((e) => e.status === "verified").map((e) => e.field)).toEqual([
      "voice.sampleLines[0]",
      "voice.sampleLines[1]",
    ]);
    expect(result.evidence.find((e) => e.status === "needs_review")?.field).toBe("voice.sampleLines");
  });

  it("checks palette colours against the extracted candidates", () => {
    expect(isCandidateColor("#101820", bundle)).toBe(true);
    expect(isCandidateColor("#123456", bundle)).toBe(false);
  });

  it("does not create duplicate claims for repeated text", () => {
    const d = { ...draft, identity: { ...draft.identity, proofPoints: ["Repeat this", "Repeat this"] } };
    const { claims } = buildEvidence(d, bundle);
    expect(claims.filter((c) => c.text === "Repeat this")).toHaveLength(1);
  });

  it("skips blank offerings when building claims", () => {
    const d = {
      ...draft,
      identity: {
        ...draft.identity,
        offerings: [
          { name: "", description: "", url: "" },
          { name: "", description: "Repair", url: "" },
          { name: "Tune-up", description: "", url: "" },
        ],
      },
    };
    const { claims } = buildEvidence(d, bundle);
    expect(claims.filter((c) => c.kind === "offering").map((c) => c.text)).toEqual(["Repair", "Tune-up"]);
  });

  it("builds claims with support and keeps every claim proposed for review", () => {
    const { claims, evidence } = buildEvidence(draft, bundle);
    const proof = claims.find((c) => c.text === "Acme has repaired 1,200 bikes since 2018.");
    const invented = claims.find((c) => c.text === "Voted best in the city");
    expect(proof).toMatchObject({ kind: "proof", supported: true, status: "proposed" });
    expect(proof?.sources[0].url).toBe("https://acme.test/about");
    expect(invented).toMatchObject({ supported: false, status: "proposed" });
    expect(claims.find((c) => c.kind === "offering")?.sources[0].url).toBe("https://acme.test/tune-up");
    expect(evidence.find((e) => e.field === "visual.palette[1]")?.status).toBe("needs_review");
  });
});

describe("evidence freshness", () => {
  const base = {
    identity: { oneLiner: "One", whatTheyDo: "Two", offerings: [], proofPoints: [] },
    rules: { compliance: [] },
    visual: { palette: [] },
    voice: { sampleLines: [] },
  } as unknown as BrandKit;

  it("only changes when evidence-bearing fields change", () => {
    expect(evidenceInputs(base)).toBe(evidenceInputs({ ...base, name: "Renamed" } as BrandKit));
    expect(evidenceInputs(base)).not.toBe(
      evidenceInputs({ ...base, identity: { ...base.identity, oneLiner: "Changed" } }),
    );
  });

  it("marks verified entries for re-review when the kit changes", () => {
    const entries = [{ id: "e", field: "f", status: "verified" as const, note: "Source matched.", sources: [] }];
    const next = markEvidenceStale(entries, true);
    expect(next[0].status).toBe("needs_review");
    expect(next[0].note).toMatch(/kit changed after extraction/i);
    expect(markEvidenceStale(entries, false)).toBe(entries);
  });

  it("only lets the client change evidence review status", () => {
    const current = [{
      id: "e1",
      field: "voice.sampleLines[0]",
      status: "needs_review" as const,
      note: "Original note",
      sources: [{ kind: "website" as const, url: "https://acme.test" }],
    }];
    const next = applyEvidenceReview(current, [{ id: "e1", status: "verified", field: "forged", note: "forged", sources: [] }]);
    expect(next[0]).toMatchObject({ status: "verified", field: "voice.sampleLines[0]", note: "Original note" });
    expect(next[0].sources[0].url).toBe("https://acme.test");
    expect(applyEvidenceReview(current, [{ id: "e1", status: "bogus" }])[0].status).toBe("needs_review");
  });
});
