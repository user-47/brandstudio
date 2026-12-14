import { describe, expect, it } from "vitest";
import { contrast, normalizeColor } from "@/lib/color";
import { buildColors } from "./theme";
import type { BrandColor } from "./kit";

const c = (hex: string, role: BrandColor["role"]): BrandColor => ({ hex, role, name: hex, evidence: "test" });

describe("buildColors", () => {
  it("keeps a palette that already passes untouched", () => {
    const { colors, fixes } = buildColors([c("#211A16", "dark"), c("#F3EDE3", "light"), c("#C7AD8C", "accent")]);
    expect(colors.dark).toBe("#211A16");
    expect(colors.page).toBe("#F3EDE3");
    expect(colors.accent).toBe("#C7AD8C");
    expect(colors.accentMid).toBe("#C7AD8C");
    expect(fixes.filter((f) => !f.startsWith("Accent text"))).toEqual([]);
  });

  it("lightens an accent that's too close to the dark colour, and reports it", () => {
    const { colors, fixes } = buildColors([c("#0B1F3A", "dark"), c("#FFFFFF", "light"), c("#1D3B8B", "accent")]);
    expect(contrast(colors.accentMid, colors.dark)).toBeGreaterThanOrEqual(4.5);
    expect(colors.accent).toBe("#1D3B8B"); // the brand colour itself is kept for chrome
    expect(fixes.some((f) => f.startsWith("Accent on dark"))).toBe(true);
  });

  it("makes every text colour pass AA on every light surface", () => {
    const { colors } = buildColors([c("#555555", "dark"), c("#EEEEEE", "light"), c("#FFD400", "accent")]);
    for (const bg of [colors.page, colors.raised, colors.muted, "#FFFFFF"]) {
      expect(contrast(colors.dark, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.accentText, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.stone, bg)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast("#FFFFFF", colors.dark)).toBeGreaterThanOrEqual(7);
  });

  it("copes with a palette missing roles", () => {
    const { colors } = buildColors([c("#E63946", "secondary")]);
    expect(contrast("#FFFFFF", colors.dark)).toBeGreaterThanOrEqual(7);
    expect(contrast(colors.dark, colors.page)).toBeGreaterThanOrEqual(7);
  });

  it("gloss stops all pass against dark", () => {
    const { colors } = buildColors([c("#111111", "dark"), c("#FAFAFA", "light"), c("#E10600", "accent")], "gloss");
    for (const s of [colors.accentHi, colors.accentMid, colors.accentLo]) expect(contrast(s, colors.dark)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("normalizeColor", () => {
  it("reads hex, rgb, hsl, bare hsl channels and oklch", () => {
    expect(normalizeColor("#abc")).toBe("#AABBCC");
    expect(normalizeColor("rgb(33, 26, 22)")).toBe("#211A16");
    expect(normalizeColor("hsl(0 0% 100%)")).toBe("#FFFFFF");
    expect(normalizeColor("222.2 47.4% 11.2%")).toBe("#0F172A");
    expect(normalizeColor("oklch(1 0 0)")).toBe("#FFFFFF");
    expect(normalizeColor("oklch(0.205 0 0)")).toBe("#171717");
  });
  it("drops translucent colours", () => {
    expect(normalizeColor("rgba(0,0,0,0.4)")).toBeNull();
    expect(normalizeColor("#00000033")).toBeNull();
  });
});
