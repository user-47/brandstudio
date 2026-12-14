import { describe, expect, it } from "vitest";
import { inferStyle, STYLE_IDS, STYLES, styleRadius } from "./styles";
import { themeFromKit } from "./theme";
import type { BrandKit } from "./kit";

const kit = (visual: Partial<BrandKit["visual"]>, finish: BrandKit["finish"] = "flat") =>
  ({
    finish,
    logo: null,
    visual: {
      palette: [
        { hex: "#121212", role: "dark", name: "d", evidence: "" },
        { hex: "#F0F2F5", role: "light", name: "l", evidence: "" },
        { hex: "#CEF24E", role: "accent", name: "a", evidence: "" },
      ],
      display: { family: "Inter", weight: 700, original: "", uppercase: false },
      body: { family: "Inter", weight: 400, original: "", uppercase: false },
      feel: "",
      photography: "",
      corners: "soft",
      logoUrl: "",
      ...visual,
    },
  }) as unknown as BrandKit;

describe("design styles", () => {
  it("lists every style once", () => {
    expect(STYLES.map((s) => s.id).sort()).toEqual([...STYLE_IDS].sort());
  });

  it("guesses a style from the kit's description of its look", () => {
    expect(inferStyle(kit({ feel: "Frosted and smoked glass, warm ivory" }))).toBe("glass");
    expect(inferStyle(kit({ feel: "Modern tech product look, startup-grade" }))).toBe("tech");
    expect(inferStyle(kit({ feel: "Bright, friendly and fun" }))).toBe("playful");
    expect(inferStyle(kit({ feel: "Loud, high-contrast poster type" }))).toBe("bold");
    expect(inferStyle(kit({ feel: "Quiet editorial serif layouts" }))).toBe("editorial");
    expect(inferStyle(kit({ feel: "Clean and calm" }))).toBe("minimal");
    expect(inferStyle(kit({ feel: "Clean and calm" }, "gloss"))).toBe("glass");
  });

  it("uses the kit's chosen style over the guess, and sets corners for it", () => {
    const t = themeFromKit(kit({ feel: "startup tech", style: "bold", corners: "round" }));
    expect(t.style).toBe("bold");
    expect(t.radius).toBe(0);
    expect(styleRadius("playful", 0.15)).toBe(1);
    expect(styleRadius("glass", 0.6)).toBe(0.6);
  });

  it("only draws gloss in the glass style", () => {
    expect(themeFromKit(kit({ style: "minimal" }, "gloss")).finish).toBe("flat");
    expect(themeFromKit(kit({ style: "glass" }, "gloss")).finish).toBe("gloss");
  });
});
