import { describe, expect, it } from "vitest";
import type { ContentPack } from "./schema";
import { hasBlockingIssue, validatePack } from "./validate";

const slide = (kind: "cover" | "text" | "question" | "end", extra: Record<string, unknown> = {}) => ({
  kind,
  layout: "standard" as const,
  eyebrow: "",
  title: "",
  body: "",
  cta: "",
  photoIdea: "",
  ...extra,
});

const base = (slides: ReturnType<typeof slide>[]): ContentPack =>
  ({
    angle: "A useful angle",
    pillar: "tips",
    hooks: ["One", "Two", "Three"],
    checkBeforePosting: [],
    brandNotes: [],
    carousel: { slides },
  }) as ContentPack;

const valid = () =>
  base([
    slide("cover", { layout: "type-cover", eyebrow: "Field guide", title: "Plan the week", body: "A calmer Monday" }),
    slide("text", { title: "Start with one thing", body: "Pick it the night before." }),
    slide("text", { layout: "checklist", title: "The short list", body: "- One\n- Two\n- Three" }),
    slide("end", { title: "Save this", body: "Keep it for Sunday.", cta: "Save this" }),
  ]);

describe("validatePack", () => {
  it("accepts a pack inside the studio's limits", () => {
    const issues = validatePack(valid());
    expect(issues.filter((i) => i.level === "error")).toEqual([]);
  });

  it("rejects too few slides and missing cover/end", () => {
    const issues = validatePack(base([slide("text"), slide("text")]));
    expect(issues.map((i) => i.message).join(" ")).toMatch(/4–10 slides/);
    expect(issues.map((i) => i.message).join(" ")).toMatch(/first slide must be the cover/);
    expect(hasBlockingIssue(issues)).toBe(true);
  });

  it("enforces character limits per slide role", () => {
    const p = valid();
    p.carousel!.slides[0].title = "This cover title is much too long for the studio";
    p.carousel!.slides[1].body = "x".repeat(221);
    p.carousel!.slides[3].cta = "This CTA is also far too long";
    const issues = validatePack(p);
    expect(issues.some((i) => i.path === "carousel.slides[0].title" && i.level === "error")).toBe(true);
    expect(issues.some((i) => i.path === "carousel.slides[1].body" && i.level === "error")).toBe(true);
    expect(issues.some((i) => i.path === "carousel.slides[3].cta" && i.level === "error")).toBe(true);
  });

  it("flags unresolved placeholders without mutating the pack", () => {
    const p = valid();
    p.carousel!.slides[1].body = "We served [number of clients] people.";
    const before = JSON.stringify(p);
    const issues = validatePack(p);
    expect(issues.some((i) => i.level === "warning" && /placeholder/.test(i.message))).toBe(true);
    expect(JSON.stringify(p)).toBe(before);
  });

  it("rejects layouts that do not belong to the slide kind", () => {
    const p = valid();
    p.carousel!.slides[0].layout = "standard";
    p.carousel!.slides[1].layout = "photo-cover";
    p.carousel!.slides[3].layout = "stat";
    const issues = validatePack(p);
    for (const i of [0, 1, 3]) {
      expect(issues.some((issue) => issue.path === `carousel.slides[${i}].layout` && issue.level === "error")).toBe(true);
    }
    expect(hasBlockingIssue(issues)).toBe(true);
  });

  it("checks layout-specific copy and hashtag counts", () => {
    const p = valid();
    p.carousel!.slides[1] = slide("text", { layout: "number", eyebrow: "Tip", title: "No numeral", body: "Body" });
    p.hashtags = ["one", "two"];
    const issues = validatePack(p);
    expect(issues.some((i) => /number in the eyebrow/.test(i.message))).toBe(true);
    expect(issues.some((i) => i.path === "hashtags")).toBe(true);
  });
});
