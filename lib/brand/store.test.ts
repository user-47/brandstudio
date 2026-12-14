import { afterAll, describe, expect, it, vi } from "vitest";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { BrandKitSchema, type BrandKit } from "./kit";
import { renderBible } from "./bible";
import { syncClaimsWithKit } from "./claims";
import type { CustomLayout } from "@/lib/studio/custom";
import type { InspirationItem } from "@/lib/studio/reference";

const root = await mkdtemp(path.join(process.env.TMPDIR || os.tmpdir(), "brand-store-"));
vi.stubEnv("BRAND_DATA_DIR", root);
const store = await import("./store");

afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

function makeKit(id: string, name: string): BrandKit {
  return BrandKitSchema.parse({
    id,
    name,
    handles: [],
    identity: { oneLiner: "One line", whatTheyDo: "What they do", offerings: [], audience: "Audience", location: "", proofPoints: [] },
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
      sampleLines: [],
    },
    pillars: [],
    rules: { truth: [], compliance: [], avoid: [] },
    platforms: [],
    notes: [],
    visual: {
      palette: [
        { hex: "#101820", name: "Ink", role: "dark", evidence: "test" },
        { hex: "#F5F1E8", name: "Paper", role: "light", evidence: "test" },
        { hex: "#E4572E", name: "Signal", role: "accent", evidence: "test" },
      ],
      display: { family: "DM Sans", weight: 700, original: "", uppercase: false },
      body: { family: "DM Sans", weight: 400, original: "", uppercase: false },
      feel: "",
      photography: "",
      corners: "soft",
      style: "minimal",
      logoUrl: "",
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    sources: { pages: [], repoFiles: [] },
  });
}

describe("renderBible claims", () => {
  it("only includes approved claims and omits unregistered text", () => {
    const kit = makeKit("claims", "Claims Co");
    kit.identity.oneLiner = "Unregistered fact";
    kit.identity.proofPoints = ["Rejected fact", "Kept fact", "Proposed fact"];
    kit.claims = [
      { id: "c1", kind: "proof", text: "Rejected fact", sources: [], supported: false, status: "rejected" },
      { id: "c2", kind: "proof", text: "Kept fact", sources: [], supported: false, status: "approved" },
      { id: "c3", kind: "proof", text: "Proposed fact", sources: [], supported: false, status: "proposed" },
      { id: "c4", kind: "proof", text: "Kept fact", sources: [], supported: false, status: "proposed" },
    ];
    const md = renderBible(kit);
    expect(md).not.toContain("Rejected fact");
    expect(md).not.toContain("Proposed fact");
    expect(md).toContain("Kept fact");
    expect(md).not.toContain("Unregistered fact");
  });

  it("omits claim-backed fields until a registry exists", () => {
    const kit = makeKit("legacy-render", "Legacy Render");
    kit.identity.oneLiner = "Unreviewed fact";
    kit.identity.whatTheyDo = "Unreviewed work";
    kit.claims = [];
    const md = renderBible(kit);
    expect(md).not.toContain("Unreviewed fact");
    expect(md).not.toContain("Unreviewed work");
    expect(md).toContain("Audience");
  });

  it("always applies compliance rules as constraints", () => {
    const kit = makeKit("compliance", "Compliance Co");
    kit.rules.compliance = ["No guaranteed rankings"];
    kit.claims = [];
    expect(renderBible(kit)).toContain("No guaranteed rankings");
  });

  it("omits blank offerings and renders partial ones cleanly", () => {
    const kit = makeKit("blank-offer", "Blank Offer");
    kit.identity.offerings = [
      { name: "", description: "", url: "" },
      { name: "", description: "Repair", url: "" },
      { name: "Tune-up", description: "", url: "" },
    ];
    kit.claims = [
      { id: "o1", kind: "offering", text: "Repair", sources: [], supported: false, status: "approved" },
      { id: "o2", kind: "offering", text: "Tune-up", sources: [], supported: false, status: "approved" },
    ];
    const md = renderBible(kit);
    expect(md).toContain("- Repair");
    expect(md).toContain("- **Tune-up**");
    expect(md).not.toContain("** :**");
    expect(md).not.toContain("- **:**");
    const blank = makeKit("blank-only", "Blank Only");
    blank.identity.offerings = [{ name: "", description: "", url: "" }];
    blank.claims = [];
    expect(renderBible(blank)).not.toContain("**Offerings**");
  });

  it("omits edited claim-backed text until it is reviewed", () => {
    const kit = makeKit("edit", "Edit Co");
    kit.identity.oneLiner = "Edited fact";
    kit.identity.whatTheyDo = "What we do";
    kit.claims = [
      { id: "f1", kind: "fact", text: "Original fact", sources: [], supported: false, status: "approved" },
      { id: "f2", kind: "fact", text: "What we do", sources: [], supported: false, status: "approved" },
    ];
    expect(renderBible(kit)).not.toContain("Edited fact");
    expect(renderBible(kit)).toContain("What we do");

    const synced = syncClaimsWithKit(kit, kit.claims);
    expect(synced.find((c) => c.text === "Edited fact")).toMatchObject({ status: "proposed", supported: false });
    const approved = synced.map((c) => (c.text === "Edited fact" ? { ...c, status: "approved" as const } : c));
    const md = renderBible({ ...kit, claims: approved });
    expect(md).toContain("Edited fact");
    expect(md).not.toContain("Original fact");
  });
});

describe("kit versioning", () => {
  it("writes revision 1 and its snapshot", async () => {
    const saved = await store.saveKit(makeKit("acme", "Acme"));
    expect(saved.revision).toBe(1);
    expect((await store.getKit("acme"))?.name).toBe("Acme");
    expect((await store.listKitVersions("acme")).map((k) => k.revision)).toEqual([1]);
    expect((await store.getKitVersion("acme", 1))?.name).toBe("Acme");
  });

  it("backfills a claim registry on every save path", async () => {
    const saved = await store.saveKit(makeKit("backfill", "Backfill"));
    expect(saved.claims.length).toBeGreaterThan(0);
    expect(saved.claims.every((c) => c.status === "proposed")).toBe(true);
  });

  it("ignores a stale lock file left by a crashed process", async () => {
    await mkdir(path.join(root, "brands", ".locks"), { recursive: true });
    await writeFile(path.join(root, "brands", ".locks", "stale.lock"), "stale");
    const saved = await store.saveKit(makeKit("stale", "Stale"));
    expect(saved.revision).toBe(1);
  });

  it("does not expose snapshots newer than the current kit", async () => {
    const first = await store.saveKit(makeKit("future", "One"));
    await mkdir(path.join(root, "brands", "future", "versions"), { recursive: true });
    await writeFile(
      path.join(root, "brands", "future", "versions", "2.json"),
      JSON.stringify({ ...first, revision: 2, name: "Uncommitted" }),
    );
    expect((await store.getKit("future"))?.revision).toBe(1);
    expect((await store.listKitVersions("future")).map((k) => k.revision)).toEqual([1]);
    expect(await store.getKitVersion("future", 2)).toBeNull();
    expect((await store.getKitVersion("future", 1))?.name).toBe("One");
  });

  it("ignores snapshots that belong to another brand", async () => {
    const first = await store.saveKit(makeKit("mismatch", "One"));
    await store.saveKit({ ...first, name: "Two" }, first.revision);
    await writeFile(
      path.join(root, "brands", "mismatch", "versions", "1.json"),
      JSON.stringify({ ...first, id: "other" }),
    );
    expect((await store.listKitVersions("mismatch")).map((k) => k.revision)).toEqual([2]);
    expect(await store.getKitVersion("mismatch", 1)).toBeNull();
    expect((await store.getKitVersion("mismatch", 2))?.name).toBe("Two");
  });

  it("increments revisions and keeps prior snapshots", async () => {
    await store.saveKit(makeKit("north", "North"));
    const second = await store.saveKit({ ...makeKit("north", "North 2"), status: "approved" });
    expect(second.revision).toBe(2);
    expect((await store.getKit("north"))?.revision).toBe(2);
    const versions = await store.listKitVersions("north");
    expect(versions.map((k) => [k.revision, k.name, k.status])).toEqual([
      [2, "North 2", "approved"],
      [1, "North", "draft"],
    ]);
  });

  it("preserves a pre-versioning kit before moving it to revision 2", async () => {
    await store.saveKit(makeKit("legacy", "Legacy"));
    const file = path.join(root, "brands", "legacy", "kit.json");
    const raw = JSON.parse(await readFile(file, "utf8"));
    await writeFile(file, JSON.stringify({ ...raw, name: "Legacy edited" }, null, 2));
    await rm(path.join(root, "brands", "legacy", "versions"), { recursive: true, force: true });

    const before = await store.listKitVersions("legacy");
    expect(before.map((k) => [k.revision, k.name])).toEqual([[1, "Legacy edited"]]);

    const previous = await store.getKit("legacy");
    const saved = await store.saveKit({ ...previous!, name: "Legacy next" });
    expect(saved.revision).toBe(2);
    const versions = await store.listKitVersions("legacy");
    expect(versions.map((k) => [k.revision, k.name])).toEqual([
      [2, "Legacy next"],
      [1, "Legacy edited"],
    ]);
  });

  it("serializes concurrent saves without losing revisions", async () => {
    const base = makeKit("race", "Race 0");
    await mkdir(path.join(root, "brands", ".locks"), { recursive: true });
    await writeFile(path.join(root, "brands", ".locks", "race.lock"), "stale");
    await Promise.all(Array.from({ length: 6 }, (_, i) => store.saveKit({ ...base, name: `Race ${i + 1}` })));
    expect((await store.getKit("race"))?.revision).toBe(6);
    const versions = await store.listKitVersions("race");
    expect(versions.map((k) => k.revision)).toEqual([6, 5, 4, 3, 2, 1]);
    expect(new Set(versions.map((k) => k.name))).toEqual(new Set(["Race 1", "Race 2", "Race 3", "Race 4", "Race 5", "Race 6"]));
  });

  it("serializes deletes with saves and leaves a valid kit or no kit", async () => {
    await store.saveKit(makeKit("doomed", "Doomed"));
    await Promise.all([
      store.saveKit({ ...makeKit("doomed", "Doomed 2") }),
      store.saveKit({ ...makeKit("doomed", "Doomed 3") }),
      store.deleteBrand("doomed"),
    ]);
    const kit = await store.getKit("doomed");
    if (kit) {
      expect(kit.revision).toBeGreaterThanOrEqual(1);
      expect((await store.listKitVersions("doomed")).length).toBeGreaterThan(0);
    }
    await store.deleteBrand("doomed");
    expect(await store.getKit("doomed")).toBeNull();
  });

  it("does not recreate a deleted brand from file writes", async () => {
    await store.saveKit(makeKit("gone", "Gone"));
    await store.deleteBrand("gone");
    await expect(store.saveFile("gone", "logo/x.svg", "<svg/>")).rejects.toBeInstanceOf(store.BrandMissingError);
    expect(await store.brandExists("gone")).toBe(false);
    expect(await store.getKit("gone")).toBeNull();
  });

  it("allows file writes after ensuring a brand folder", async () => {
    await store.ensureBrandDir("fresh");
    await expect(store.saveFile("fresh", "sources/logo.svg", "<svg/>")).resolves.toContain(
      "/api/brands/fresh/files/sources/logo.svg",
    );
    expect(await store.getKit("fresh")).toBeNull();
    await store.deleteBrand("fresh");
  });

  it("can refuse to recreate a deleted brand during a multi-step save", async () => {
    await store.ensureBrandDir("onboard");
    await store.deleteBrand("onboard");
    await expect(
      store.saveKit(makeKit("onboard", "Onboard"), undefined, { requireExistingDir: true }),
    ).rejects.toBeInstanceOf(store.BrandMissingError);
    expect(await store.brandExists("onboard")).toBe(false);
  });

  it("serializes file writes with deletes", async () => {
    await store.saveKit(makeKit("filerace", "File Race"));
    await Promise.allSettled([
      store.saveFile("filerace", "media/a.txt", "a"),
      store.deleteBrand("filerace"),
    ]);
    expect(await store.brandExists("filerace")).toBe(false);
    expect(await store.getKit("filerace")).toBeNull();
  });

  it("atomically claims distinct ids for concurrent onboarding", async () => {
    const ids = await Promise.all(Array.from({ length: 10 }, () => store.claimBrandId("same")));
    expect(new Set(ids).size).toBe(10);
    expect(ids).toContain("same");
    expect(ids).toContain("same-2");
    for (const id of ids) expect(await store.brandExists(id)).toBe(true);
    await Promise.all(ids.map((id) => store.deleteBrand(id)));
  });

  it("does not lose media entries under concurrent adds", async () => {
    await store.saveKit(makeKit("media", "Media"));
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        store.addMedia("media", [{ src: `/img/${i}.png`, name: `${i}`, width: 1, height: 1, from: "test" }]),
      ),
    );
    const media = await store.listMedia("media");
    expect(media).toHaveLength(20);
    expect(new Set(media.map((m) => m.src))).toEqual(new Set(Array.from({ length: 20 }, (_, i) => `/img/${i}.png`)));
  });

  it("does not lose inspiration or layout entries under concurrent adds", async () => {
    await store.saveKit(makeKit("boards", "Boards"));
    const inspiration = (i: number): InspirationItem => ({
      id: `ref-${i}`,
      src: `/ref/${i}.png`,
      name: `Ref ${i}`,
      createdAt: new Date().toISOString(),
      match: {} as InspirationItem["match"],
    });
    const layout = (i: number): CustomLayout => ({
      id: `lay-${i}`,
      name: `Layout ${i}`,
      createdAt: new Date().toISOString(),
      spec: { name: `Layout ${i}`, orientation: "portrait", background: "dark", blocks: [] },
    });
    await Promise.all([
      ...Array.from({ length: 20 }, (_, i) => store.addInspiration("boards", inspiration(i))),
      ...Array.from({ length: 20 }, (_, i) => store.addLayout("boards", layout(i))),
    ]);
    expect(await store.listInspiration("boards")).toHaveLength(20);
    expect(await store.listLayouts("boards")).toHaveLength(20);
  });

  it("rejects a stale expected revision", async () => {
    const first = await store.saveKit(makeKit("conflict", "One"));
    const second = await store.saveKit({ ...first, name: "Two" }, first.revision);
    expect(second.revision).toBe(2);
    await expect(store.saveKit({ ...first, name: "Stale" }, first.revision)).rejects.toBeInstanceOf(store.RevisionConflictError);
    expect((await store.getKit("conflict"))?.name).toBe("Two");
  });
});
