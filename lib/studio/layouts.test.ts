import { describe, expect, it } from "vitest";
import { packToCarousel } from "@/lib/engine/to-carousel";
import type { ContentPack } from "@/lib/engine/schema";
import { dealLayouts, fits, suits } from "./layouts";
import { applyLayoutToCarousel, applyToCarousel, applyToThumbnail, favouriteLayouts, type DesignMatch, type InspirationItem } from "./reference";
import { LayoutSpecSchema, photoCount, type CustomLayout } from "./custom";
import { carouselDefaults, newId, type Slide } from "./templates/carousel";
import { textDefaults } from "./templates/slides";
import { thumbnailDefaults } from "./templates/thumbnail";

const text = (d: Partial<typeof textDefaults>): Slide => ({ id: newId(), kind: "text", d: { ...textDefaults, inset: null, ...d } });

/** A seeded random, so dealing is repeatable in tests. */
const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe("layout fit", () => {
  it("offers only layouts the words can fill", () => {
    expect(fits({ eyebrow: "Tip 03", heading: "Plan on paper", body: "One line.", inset: null })).toEqual(["standard", "number"]);
    expect(fits({ eyebrow: "", heading: "72%", body: "of people agree", inset: null })).toContain("stat");
    expect(fits({ eyebrow: "", heading: "Your plan", body: "- a\n- b\n- c", inset: null })).toContain("checklist");
    expect(fits({ eyebrow: "", heading: "Pick one", body: "Plan A: x\nPlan B: y", inset: null })).toContain("plans");
    expect(fits({ eyebrow: "", heading: "A long headline that is not a figure", body: "x", inset: null })).not.toContain("stat");
  });

  it("refuses an engine layout the words can't show", () => {
    expect(suits({ eyebrow: "No number", heading: "x", body: "y", inset: null }, "number")).toBe(false);
    expect(suits({ eyebrow: "", heading: "x", body: "one\ntwo\nthree", inset: null }, "plans")).toBe(true);
  });
});

describe("dealing layouts", () => {
  const slides: Slide[] = [
    { id: "c", kind: "cover", d: { ...thumbnailDefaults, photo: { src: "/p.jpg", x: 0.5, y: 0.5, zoom: 1 } } },
    ...[1, 2, 3, 4, 5].map((n) => text({ eyebrow: `Tip 0${n}`, heading: n === 3 ? "40%" : "A headline", body: "- one\n- two\n- three" })),
    { id: "e", kind: "end", d: { ...carouselDefaults.slides[0].d } } as unknown as Slide,
  ];

  it("never repeats a layout on consecutive text slides, and keeps the words", () => {
    for (let seed = 1; seed < 40; seed++) {
      const dealt = dealLayouts(slides, seeded(seed));
      const variants = dealt.filter((s) => s.kind === "text").map((s) => (s.kind === "text" ? s.d.variant : undefined));
      for (let i = 1; i < variants.length; i++) expect(variants[i]).not.toBe(variants[i - 1]);
      dealt.forEach((s, i) => s.kind === "text" && expect(s.d.heading).toBe((slides[i].d as typeof textDefaults).heading));
    }
  });

  it("changes the cover's layout and leaves other slides alone", () => {
    const dealt = dealLayouts(slides, seeded(7));
    expect(dealt[0].kind === "cover" && dealt[0].d.layout).not.toBe(thumbnailDefaults.layout);
    expect(dealt.at(-1)).toBe(slides.at(-1));
  });
});

describe("idea engine layouts", () => {
  const pack = (layouts: (string | undefined)[]): ContentPack =>
    ({
      angle: "",
      pillar: "",
      hooks: [],
      checkBeforePosting: [],
      brandNotes: [],
      carousel: {
        slides: [
          { kind: "cover", layout: layouts[0], eyebrow: "", title: "T", body: "", cta: "", photoIdea: "" },
          { kind: "text", layout: layouts[1], eyebrow: "Tip 02", title: "Heading", body: "x", cta: "", photoIdea: "" },
          { kind: "text", layout: layouts[2], eyebrow: "No number", title: "Heading", body: "x", cta: "", photoIdea: "" },
        ],
      },
    }) as ContentPack;

  it("uses the engine's layouts where the words suit them, standard otherwise", () => {
    const c = packToCarousel(pack(["type-cover", "number", "number"]));
    expect(c.slides.map((s) => (s.kind === "cover" ? s.d.layout : s.kind === "text" ? s.d.variant : null))).toEqual(["type", "number", "standard"]);
  });

  it("opens packs saved before layouts existed", () => {
    const c = packToCarousel(pack([undefined, undefined, undefined]));
    expect(c.slides.map((s) => (s.kind === "cover" ? s.d.layout : s.kind === "text" ? s.d.variant : null))).toEqual(["bottom", "standard", "standard"]);
  });
});

describe("matching a design", () => {
  const match: DesignMatch = {
    description: "",
    kind: "stat",
    style: "bold",
    background: "dark",
    coverLayout: "type",
    textLayout: "standard",
    align: "left",
    position: "middle",
    typeface: "modern",
    textSize: "larger",
    techniques: [],
    cannotMatch: [],
    newLayoutIdea: "",
  };

  it("adds a slide in the reference's layout before the end slide and takes its look", () => {
    const c = applyToCarousel({ ...carouselDefaults, slides: [text({}), { ...text({}), kind: "end" } as unknown as Slide] }, match, null);
    expect(c.style).toBe("bold");
    expect(c.font).toBe("modern");
    expect(c.slides).toHaveLength(3);
    expect(c.slides[1].kind === "text" && c.slides[1].d.variant).toBe("stat");
  });

  it("gives a thumbnail the reference's layout but keeps its words", () => {
    const d = applyToThumbnail({ ...thumbnailDefaults, title: "Mine" }, { ...match, kind: "thumbnail", background: "light" });
    expect(d).toMatchObject({ layout: "type", panel: "light", style: "bold", title: "Mine" });
  });

  it("ranks the board's layouts for the idea engine", () => {
    const item = (m: Partial<DesignMatch>): InspirationItem => ({ id: newId(), src: "", name: "", createdAt: "", match: { ...match, ...m } });
    expect(favouriteLayouts([item({}), item({}), item({ kind: "cover", coverLayout: "framed" })])).toEqual(["stat", "framed-cover"]);
  });
});

describe("custom layouts", () => {
  const spec = {
    name: "Photo trio",
    orientation: "portrait" as const,
    background: "light" as const,
    blocks: [
      { role: "photo" as const, x: 5, y: 5, w: 40, h: 30, align: "left" as const, valign: "top" as const, size: "m" as const, emphasis: "normal" as const, fill: "none" as const, shape: "rect" as const, photo: 3, rotate: -4, caps: false },
      { role: "title" as const, x: 5, y: 70, w: 90, h: 15, align: "left" as const, valign: "top" as const, size: "xl" as const, emphasis: "normal" as const, fill: "none" as const, shape: "rect" as const, photo: 0, rotate: 0, caps: false },
    ],
  };
  const layout: CustomLayout = { id: "l1", name: "Photo trio", spec, createdAt: "" };

  it("accepts a model-written spec and counts its photos", () => {
    expect(LayoutSpecSchema.safeParse(spec).success).toBe(true);
    expect(photoCount(spec)).toBe(3);
    expect(photoCount({ ...spec, blocks: [spec.blocks[1]], background: "photo" })).toBe(1);
  });

  it("adds a slide in the layout, with three photo slots, before the end slide", () => {
    const p = { src: "/a.jpg", x: 0.5, y: 0.5, zoom: 1 };
    const c = applyLayoutToCarousel({ ...carouselDefaults, slides: [text({}), { ...text({}), kind: "end" } as unknown as Slide] }, layout, [p, p, null]);
    const s = c.slides[1];
    expect(s.kind === "text" && s.d.variant).toBe("custom");
    expect(s.kind === "text" && s.d.custom?.id).toBe("l1");
    expect(s.kind === "text" && [s.d.inset, ...(s.d.photos ?? [])].map(Boolean)).toEqual([true, true, false]);
  });

  it("includes the brand's own layouts when shuffling", () => {
    const many = Array.from({ length: 8 }, () => text({ heading: "A headline", body: "One line." }));
    const dealt = dealLayouts(many, seeded(3), [layout]);
    expect(dealt.some((s) => s.kind === "text" && s.d.variant === "custom" && s.d.custom?.id === "l1")).toBe(true);
  });
});
