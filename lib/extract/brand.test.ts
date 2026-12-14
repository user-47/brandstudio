import { describe, expect, it, vi } from "vitest";
import type { KitDraft } from "@/lib/brand/kit";
import type { SourceBundle } from "@/lib/ingest/types";

vi.mock("@/lib/google-fonts", () => ({ resolveGoogleFont: vi.fn(async () => true) }));

const { finalizeDraft } = await import("./brand");

const draft = (palette: KitDraft["visual"]["palette"]) =>
  ({
    notes: [],
    visual: {
      palette,
      display: { family: "Inter", weight: 700, original: "", uppercase: false },
      body: { family: "Inter", weight: 400, original: "", uppercase: false },
      logoUrl: "",
    },
  }) as unknown as KitDraft;

const bundle = (colors: SourceBundle["colors"]) => ({ colors, logos: [] }) as unknown as SourceBundle;

describe("finalizeDraft palette provenance", () => {
  it("does not use model-suggested colours when no candidates were extracted", async () => {
    const out = await finalizeDraft(
      draft([{ hex: "#123456", name: "Model guess", role: "dark", evidence: "model" }]),
      bundle([]),
    );
    expect(out.visual.palette.map((c) => c.hex)).toEqual(["#1A1A1A", "#FAFAF7", "#3B5BDB"]);
    expect(out.notes.some((n) => n.field === "palette" && /No source colours/.test(n.note))).toBe(true);
  });

  it("keeps a model colour only when it is an extracted candidate", async () => {
    const out = await finalizeDraft(
      draft([{ hex: "#123456", name: "Brand", role: "dark", evidence: "css" }]),
      bundle([{ hex: "#123456", score: 5, count: 1, contexts: [] }]),
    );
    expect(out.visual.palette.map((c) => c.hex)).toContain("#123456");
    expect(out.notes.some((n) => /No source colours/.test(n.note))).toBe(false);
  });
});
