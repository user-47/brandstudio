import { describe, expect, it } from "vitest";
import { setScope } from "./scope";
import { carouselDefaults, changeKind, makeSlide, numberRange, slideNumber, slideVideos, type CarouselDraft, type Slide } from "./templates/carousel";
import { splitNumber } from "./templates/slides";

const carousel = (n: number, extra: Partial<CarouselDraft> = {}): CarouselDraft => ({
  ...carouselDefaults,
  slides: Array.from({ length: n }, (_, j) => ({ ...makeSlide(j === 0 ? "cover" : j === n - 1 ? "end" : "text"), id: `s${j}` })),
  ...extra,
});

describe("slide numbering", () => {
  it("numbers every slide by default", () => {
    const c = carousel(5);
    expect([0, 1, 4].map((i) => slideNumber(c, i))).toEqual(["1 / 5", "2 / 5", "5 / 5"]);
  });

  it("starts and ends where chosen, counting only those slides", () => {
    const c = carousel(6, { numberStart: "s1", numberEnd: "s4" });
    expect(c.slides.map((_, i) => slideNumber(c, i))).toEqual([null, "1 / 4", "2 / 4", "3 / 4", "4 / 4", null]);
  });

  it("falls back to every slide if the chosen slides are gone or out of order", () => {
    expect(numberRange(carousel(4, { numberStart: "missing" }))).toEqual({ first: 0, last: 3 });
    expect(numberRange(carousel(4, { numberStart: "s3", numberEnd: "s1" }))).toEqual({ first: 0, last: 3 });
  });

  it("shows nothing when numbers are off or only one slide is in range", () => {
    expect(slideNumber(carousel(4, { numbers: false }), 1)).toBeNull();
    expect(slideNumber(carousel(4, { numberStart: "s2", numberEnd: "s2" }), 2)).toBeNull();
  });
});

describe("changing a slide's type", () => {
  const text: Slide = { id: "t", kind: "text", d: { ...(makeSlide("text").d as Extract<Slide, { kind: "text" }>["d"]), eyebrow: "Tip 01", heading: "Book the bullet train early", body: "Seats sell out." } };

  it("keeps the id and carries the words over", () => {
    const photo = changeKind(text, "photo");
    expect(photo.id).toBe("t");
    expect(photo.kind).toBe("photo");
    if (photo.kind !== "photo") throw new Error();
    expect(photo.d.label).toBe("Tip 01");
    expect(photo.d.caption).toBe("Book the bullet train early");
  });

  it("fills a new photo slide from the brand's library", () => {
    setScope({ id: "acme", handle: "@acme", site: "acme.com", photos: ["/api/brands/acme/files/media/site-01.jpg"] });
    const photo = changeKind(text, "photo");
    if (photo.kind !== "photo") throw new Error();
    expect(photo.d.photo?.src).toBe("/api/brands/acme/files/media/site-01.jpg");
    expect(makeSlide("end").kind === "end" && (makeSlide("end").d as { body: string }).body).toContain("@acme");
    setScope({ id: "default", handle: "@yourbrand", site: "yourbrand.com", photos: [] });
  });

  it("restores the slide exactly when switched back", () => {
    const back = changeKind(changeKind(text, "photo"), "text");
    expect(back.kind).toBe("text");
    expect(back.d).toEqual(text.d);
  });
});

describe("text slide layouts", () => {
  const video = { src: "/v.mp4", x: 0.5, y: 0.5, zoom: 1, video: { start: 0, length: 5, duration: 10, sound: false } };

  it("reads the big number from the label", () => {
    expect(splitNumber("Tip 3")).toEqual({ numeral: "03", rest: "Tip" });
    expect(splitNumber("Step 12 · Prep")).toEqual({ numeral: "12", rest: "Step · Prep" });
    expect(splitNumber("Bonus")).toEqual({ numeral: null, rest: "Bonus" });
  });

  it("keeps the layout when the slide changes type and back", () => {
    const text = makeSlide("text") as Extract<Slide, { kind: "text" }>;
    const quote: Slide = { ...text, d: { ...text.d, variant: "quote", heading: "Plan the week" } };
    const back = changeKind(changeKind(quote, "end"), "text");
    expect(back.kind === "text" && back.d.variant).toBe("quote");
  });

  it("only exports the slide's own video in layouts that show it", () => {
    const c = carousel(3);
    const text = makeSlide("text") as Extract<Slide, { kind: "text" }>;
    const withInset = (variant?: "standard" | "quote" | "split"): Slide => ({ ...text, d: { ...text.d, variant, inset: video } });
    expect(slideVideos(withInset(), c)).toHaveLength(1);
    expect(slideVideos(withInset("quote"), c)).toHaveLength(0);
    expect(slideVideos(withInset("split"), c)).toHaveLength(1);
  });
});
