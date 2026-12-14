import { describe, expect, it } from "vitest";
import { applyClaimReview, syncClaimsWithKit } from "./claims";
import type { BrandClaim, BrandKit } from "./kit";

const current: BrandClaim[] = [
  {
    id: "c1",
    kind: "proof",
    text: "Verified fact",
    sources: [{ kind: "website", url: "https://acme.test/about", quote: "Verified fact" }],
    supported: true,
    status: "proposed",
  },
  { id: "c2", kind: "proof", text: "Unsupported fact", sources: [], supported: false, status: "proposed" },
];

describe("syncClaimsWithKit", () => {
  const kit = {
    identity: {
      oneLiner: "Same fact",
      whatTheyDo: "What we do",
      offerings: [],
      proofPoints: ["New proof"],
    },
    rules: { compliance: [] },
  } as unknown as BrandKit;
  const existing: BrandClaim[] = [
    { id: "fact-1", kind: "fact", text: "Same fact", sources: [], supported: false, status: "approved" },
    { id: "proof-1", kind: "proof", text: "Old proof", sources: [], supported: true, status: "approved" },
  ];

  it("turns edited text into a proposed claim and retires the old text", () => {
    const next = syncClaimsWithKit(kit, existing);
    expect(next.find((c) => c.id === "fact-1")).toMatchObject({ status: "approved" });
    expect(next.find((c) => c.id === "proof-1")).toMatchObject({ status: "rejected" });
    const added = next.find((c) => c.text === "New proof");
    expect(added).toMatchObject({ kind: "proof", supported: false, status: "proposed", sources: [] });
    expect(added?.id).toMatch(/^manual-proof-/);
  });

  it("skips blank offerings and keeps partial ones", () => {
    const blankKit = {
      identity: {
        oneLiner: "",
        whatTheyDo: "",
        offerings: [{ name: "", description: "", url: "" }],
        proofPoints: [],
      },
      rules: { compliance: [] },
    } as unknown as BrandKit;
    expect(syncClaimsWithKit(blankKit, [])).toEqual([]);
    const partial = {
      ...blankKit,
      identity: {
        ...blankKit.identity,
        offerings: [
          { name: "", description: "Repair", url: "" },
          { name: "Tune-up", description: "", url: "" },
        ],
      },
    } as BrandKit;
    expect(syncClaimsWithKit(partial, []).map((c) => c.text)).toEqual(["Repair", "Tune-up"]);
  });

  it("backfills proposed claims for a legacy kit with no registry", () => {
    const legacy = {
      identity: { oneLiner: "Legacy fact", whatTheyDo: "What we do", offerings: [], proofPoints: ["Legacy proof"] },
      rules: { compliance: ["Legacy rule"] },
    } as unknown as BrandKit;
    const next = syncClaimsWithKit(legacy, []);
    expect(next.length).toBeGreaterThan(0);
    expect(next.every((c) => c.status === "proposed" && !c.supported && c.sources.length === 0)).toBe(true);
    expect(next.map((c) => c.text)).toEqual(expect.arrayContaining(["Legacy fact", "Legacy proof", "Legacy rule"]));
  });

  it("keeps the strongest review status when duplicate rows exist", () => {
    const dupeKit = {
      identity: { oneLiner: "Fact", whatTheyDo: "What", offerings: [], proofPoints: ["Duplicate proof"] },
      rules: { compliance: [] },
    } as unknown as BrandKit;
    const dupes: BrandClaim[] = [
      { id: "d1", kind: "proof", text: "Duplicate proof", sources: [], supported: false, status: "approved" },
      { id: "d2", kind: "proof", text: "Duplicate proof", sources: [], supported: false, status: "proposed" },
    ];
    const next = syncClaimsWithKit(dupeKit, dupes);
    const rows = next.filter((c) => c.text === "Duplicate proof");
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("approved");
  });

  it("dedupes repeated claim text", () => {
    const dupeKit = {
      identity: { oneLiner: "Same", whatTheyDo: "Same", offerings: [], proofPoints: ["Same proof", "Same proof"] },
      rules: { compliance: [] },
    } as unknown as BrandKit;
    const next = syncClaimsWithKit(dupeKit, []);
    const keys = next.map((c) => `${c.kind}|${c.text}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(next.filter((c) => c.text === "Same proof")).toHaveLength(1);
  });

  it("collapses duplicate retired claims on repeated saves", () => {
    const emptyKit = {
      identity: { oneLiner: "", whatTheyDo: "", offerings: [], proofPoints: [] },
      rules: { compliance: [] },
    } as unknown as BrandKit;
    const dupes: BrandClaim[] = [
      { id: "old1", kind: "proof", text: "Old proof", sources: [], supported: false, status: "rejected" },
      { id: "old2", kind: "proof", text: "Old proof", sources: [], supported: false, status: "proposed" },
    ];
    const first = syncClaimsWithKit(emptyKit, dupes);
    expect(first.filter((c) => c.text === "Old proof")).toHaveLength(1);
    expect(first[0].status).toBe("rejected");
    const second = syncClaimsWithKit(emptyKit, first);
    expect(second.filter((c) => c.text === "Old proof")).toHaveLength(1);
  });

  it("is idempotent once the new claim has been reviewed", () => {
    const first = syncClaimsWithKit(kit, existing);
    const reviewed = first.map((c) => (c.text === "New proof" ? { ...c, status: "approved" as const } : c));
    expect(syncClaimsWithKit(kit, reviewed)).toEqual(reviewed);
  });
});

describe("applyClaimReview", () => {
  it("changes review status without changing text, sources or support", () => {
    const next = applyClaimReview(current, [
      { id: "c1", status: "approved", text: "Forged", supported: false, sources: [{ kind: "website", url: "https://evil.test" }] },
    ]);
    expect(next[0]).toMatchObject({ text: "Verified fact", supported: true, status: "approved" });
    expect(next[0].sources[0].url).toBe("https://acme.test/about");
    expect(next[1]).toEqual(current[1]);
  });

  it("ignores unknown ids, invalid statuses and non-array input", () => {
    expect(applyClaimReview(current, [{ id: "nope", status: "approved" }])).toEqual(current);
    expect(applyClaimReview(current, [{ id: "c1", status: "verified" }])).toEqual(current);
    expect(applyClaimReview(current, null)).toEqual(current);
  });
});
