import { describe, expect, it } from "vitest";
import { Evidence, analyzeConfig, analyzeCss, cleanFamily } from "./css";
import { parseRepoUrl, scoreFile } from "./github";
import { parseRobots, scorePage } from "./website";

describe("css evidence", () => {
  it("ranks design-token variables above one-off colours and ignores Tailwind's palette", () => {
    const ev = new Evidence();
    analyzeCss(":root{--brand-primary:#E63946;--color-red-500:oklch(63.7% .237 25.331);--background:#fff}.x{border-color:#123456}", ev, "globals.css");
    const top = ev.topColors().map((c) => c.hex);
    expect(top[0]).toBe("#E63946");
    expect(top).not.toContain("#FB2C36"); // Tailwind red-500
    expect(top.indexOf("#123456")).toBeGreaterThan(top.indexOf("#FFFFFF"));
  });

  it("finds fonts from font-family, next/font and config files", () => {
    const ev = new Evidence();
    analyzeCss("body{font-family:'__Outfit_a1b2c3', '__Outfit_Fallback_a1b2c3', system-ui}", ev, "x");
    analyzeConfig('import { DM_Sans, Playfair_Display as Serif } from "next/font/google";', ev, "layout.tsx");
    expect(ev.topFonts().map((f) => f.family)).toEqual(expect.arrayContaining(["Outfit", "DM Sans", "Playfair Display"]));
  });

  it("cleans font-family lists", () => {
    expect(cleanFamily('"Inter", -apple-system, sans-serif')).toBe("Inter");
    expect(cleanFamily("system-ui, sans-serif")).toBeNull();
    expect(cleanFamily("500")).toBeNull();
    expect(cleanFamily('"Noto Color Emoji")')).toBeNull();
  });

  it("ignores font-weight and font-size tokens", () => {
    const ev = new Evidence();
    analyzeCss(":root{--font-weight-medium:500;--font-size-lg:1.125rem;--font-heading:'Outfit',sans-serif}", ev, "x");
    expect(ev.topFonts().map((f) => f.family)).toEqual(["Outfit"]);
  });
});

describe("crawling choices", () => {
  it("prefers about and services pages over deep posts", () => {
    const about = scorePage(new URL("https://x.com/about-us")).score;
    const post = scorePage(new URL("https://x.com/blog/2024/some-post")).score;
    expect(about).toBeGreaterThan(post);
    expect(scorePage(new URL("https://x.com/")).kind).toBe("home");
  });

  it("reads robots.txt rules for all crawlers", () => {
    const r = parseRobots("User-agent: Googlebot\nDisallow: /\n\nUser-agent: *\nDisallow: /private\nSitemap: https://x.com/sitemap.xml");
    expect(r.disallow).toEqual(["/private"]);
    expect(r.sitemaps).toEqual(["https://x.com/sitemap.xml"]);
  });
});

describe("repo reading", () => {
  it("parses repo links", () => {
    expect(parseRepoUrl("https://github.com/acme/site")).toEqual({ owner: "acme", repo: "site", ref: undefined, subpath: undefined });
    expect(parseRepoUrl("github.com/acme/site/tree/main/web")).toMatchObject({ ref: "main", subpath: "web" });
    expect(parseRepoUrl("acme/site.git")).toMatchObject({ owner: "acme", repo: "site" });
  });

  it("scores brand docs and tokens highest and skips build output", () => {
    expect(scoreFile("BRAND.md", 1000)).toBe(100);
    expect(scoreFile("tailwind.config.ts", 1000)).toBeGreaterThan(scoreFile("README.md", 1000));
    expect(scoreFile("app/globals.css", 1000)).toBeGreaterThan(50);
    expect(scoreFile("node_modules/x/README.md", 10)).toBe(0);
    expect(scoreFile(".next/static/css/app.css", 10)).toBe(0);
  });
});
