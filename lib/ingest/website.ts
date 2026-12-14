import "server-only";
import * as cheerio from "cheerio";
import { Evidence, analyzeCss, fontsFromLinks } from "./css";
import { fetchText, pool, safeFetch } from "./http";
import type { PageDoc, Progress, WebsiteSource } from "./types";

/**
 * Crawls a brand's website: robots.txt, sitemap and links → the ~20 pages that say the most
 * about the brand (home, about, services, products, a few posts) → text, headings, CSS evidence,
 * logo and photo candidates, social links and structured data.
 *
 * Plain HTTP, no JavaScript: sites that render everything client-side come back thin, and
 * `skipped` / warnings say so (headless rendering is Phase 2).
 */

export const MAX_PAGES = 20;
const MAX_PAGE_CHARS = 12_000;

export interface Candidate {
  url: string;
  why: string;
  score: number;
  inlineSvg?: string;
}

export interface CrawlResult {
  site: WebsiteSource;
  evidence: Evidence;
  logos: Candidate[];
  images: Candidate[];
  warnings: string[];
}

export function normalizeSite(input: string): URL {
  const s = input.trim();
  const url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  url.hash = "";
  return url;
}

const sameSite = (a: URL, b: URL) => a.hostname.replace(/^www\./, "") === b.hostname.replace(/^www\./, "");

// ─── robots.txt ──────────────────────────────────────────────────────────────

interface Robots {
  disallow: string[];
  allow: string[];
  sitemaps: string[];
}

export function parseRobots(txt: string): Robots {
  const out: Robots = { disallow: [], allow: [], sitemaps: [] };
  let applies = false;
  let lastWasAgent = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([\w-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === "sitemap") {
      out.sitemaps.push(val);
      continue;
    }
    if (key === "user-agent") {
      const ours = val === "*" || /brandstudio/i.test(val);
      applies = lastWasAgent ? applies || ours : ours;
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!applies) continue;
    if (key === "disallow" && val) out.disallow.push(val);
    if (key === "allow" && val) out.allow.push(val);
  }
  return out;
}

function robotsAllows(r: Robots, pathname: string) {
  const match = (rule: string) => {
    const re = new RegExp("^" + rule.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
    return re.test(pathname);
  };
  const dis = r.disallow.filter(match).sort((a, b) => b.length - a.length)[0];
  if (!dis) return true;
  const allow = r.allow.filter(match).sort((a, b) => b.length - a.length)[0];
  return Boolean(allow && allow.length >= dis.length);
}

// ─── which pages ─────────────────────────────────────────────────────────────

const SKIP_PATH =
  /\.(jpe?g|png|gif|webp|avif|svg|ico|pdf|zip|mp4|mov|mp3|css|js|json|xml|txt|woff2?)$|\/(wp-admin|wp-json|wp-content|cdn-cgi|cart|checkout|account|login|signin|sign-in|register|search|feed|tag|tags|author|category|categories|privacy|terms|cookie|legal|sitemap)(\/|$)|\/page\/\d+/i;

const KEYWORDS: [RegExp, number, string][] = [
  [/about|our-story|story|who-we-are|mission|values|team|founder|meet/, 12, "about"],
  [/services|what-we-do|solutions|offer|how-it-works|process|approach/, 9, "offer"],
  [/products?|shop|store|collections?|menu|catalog/, 6, "product"],
  [/work|portfolio|case-stud|projects|clients|results/, 6, "work"],
  [/pricing|plans|packages|book|membership/, 5, "pricing"],
  [/faq|help|questions/, 5, "faq"],
  [/press|media-kit|brand|partners|collab|work-with/, 6, "press"],
  [/contact|visit|locations?/, 3, "contact"],
  [/blog|journal|news|stories|articles|posts|insights|guides?/, 3, "post"],
];

export function scorePage(u: URL): { score: number; kind: string } {
  const p = u.pathname.toLowerCase().replace(/\/+$/, "") || "/";
  if (p === "/") return { score: 100, kind: "home" };
  const depth = p.split("/").filter(Boolean).length;
  let best = { score: 1, kind: "other" };
  for (const [re, s, kind] of KEYWORDS) if (re.test(p) && s > best.score) best = { score: s, kind };
  // Posts and products live one level down; index pages (/blog, /shop) are worth more than one item.
  const itemPage = depth > 1 && (best.kind === "post" || best.kind === "product");
  return { score: best.score * (itemPage ? 0.6 : 1) - depth * 0.8, kind: itemPage ? `${best.kind}-item` : best.kind };
}

function pickPages(home: URL, urls: Set<string>): string[] {
  const caps: Record<string, number> = { "post-item": 4, "product-item": 4, other: 3 };
  const used: Record<string, number> = {};
  const ranked = [...urls]
    .map((u) => ({ u, ...scorePage(new URL(u)) }))
    .filter((x) => x.u !== home.href)
    .sort((a, b) => b.score - a.score);
  const out = [home.href];
  for (const r of ranked) {
    if (out.length >= MAX_PAGES) break;
    const cap = caps[r.kind];
    if (cap !== undefined && (used[r.kind] ?? 0) >= cap) continue;
    used[r.kind] = (used[r.kind] ?? 0) + 1;
    out.push(r.u);
  }
  return out;
}

function cleanUrl(href: string, base: URL): URL | null {
  try {
    const u = new URL(href, base);
    if (!/^https?:$/.test(u.protocol) || !sameSite(u, base)) return null;
    u.hash = "";
    u.search = "";
    if (SKIP_PATH.test(u.pathname)) return null;
    return u;
  } catch {
    return null;
  }
}

async function sitemapUrls(home: URL, robots: Robots): Promise<string[]> {
  const queue = robots.sitemaps.length ? robots.sitemaps.slice(0, 3) : [new URL("/sitemap.xml", home).href];
  const out = new Set<string>();
  for (let i = 0; i < queue.length && i < 6 && out.size < 600; i++) {
    const r = await fetchText(queue[i], { maxBytes: 4_000_000 }).catch(() => null);
    if (!r || r.status !== 200) continue;
    const locs = [...r.text.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([^<\]]+)/g)].map((m) => m[1].trim());
    if (/<sitemapindex/i.test(r.text)) {
      // Prefer page sitemaps over product/image ones when there are many.
      queue.push(...locs.sort((a, b) => Number(/page|post/.test(b)) - Number(/page|post/.test(a))).slice(0, 4));
    } else for (const l of locs.slice(0, 600)) out.add(l);
  }
  return [...out];
}

// ─── reading a page ──────────────────────────────────────────────────────────

const SOCIAL = /(instagram\.com|tiktok\.com|facebook\.com|linkedin\.com|youtube\.com|youtu\.be|pinterest\.[a-z.]+|x\.com|twitter\.com|threads\.net|snapchat\.com|behance\.net|dribbble\.com)\/[^"'\s?#]+/i;

interface ParsedPage {
  doc: PageDoc;
  blocks: string[];
  links: string[];
  stylesheets: string[];
  inlineCss: string;
  fontLinks: string[];
  socials: string[];
  structured: unknown[];
  logos: Candidate[];
  images: Candidate[];
  siteName: string;
  themeColor: string;
}

function parsePage(html: string, url: URL): ParsedPage {
  const $ = cheerio.load(html);
  const meta = (sel: string) => $(sel).attr("content")?.trim() ?? "";
  const abs = (h: string | undefined) => {
    if (!h) return "";
    try {
      return new URL(h, url).href;
    } catch {
      return "";
    }
  };

  const structured: unknown[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).text());
      const items = (Array.isArray(data) ? data : data["@graph"] ?? [data]) as Record<string, unknown>[];
      for (const it of items) {
        const t = String(it?.["@type"] ?? "");
        if (/Organization|LocalBusiness|Person|Brand|Store|Restaurant|WebSite/.test(t)) {
          const { name, description, logo, sameAs, address, slogan, founder, foundingDate, areaServed, telephone, priceRange } = it;
          structured.push({ "@type": t, name, description, logo, sameAs, address, slogan, founder, foundingDate, areaServed, telephone, priceRange });
        }
      }
    } catch {
      /* ignore broken JSON-LD */
    }
  });

  // Logo candidates.
  const logos: Candidate[] = [];
  $("img").each((_, el) => {
    const $el = $(el);
    const hay = [$el.attr("src"), $el.attr("alt"), $el.attr("class"), $el.attr("id"), $el.parent().attr("class")].join(" ").toLowerCase();
    if (!/logo|brand|wordmark|emblem/.test(hay)) return;
    const inHeader = $el.closest("header, nav, [class*=header], [class*=navbar]").length > 0;
    const src = abs($el.attr("src") ?? $el.attr("data-src"));
    if (src && !src.startsWith("data:")) logos.push({ url: src, why: `<img> "${($el.attr("alt") ?? "").slice(0, 40)}"${inHeader ? " in header" : ""}`, score: inHeader ? 40 : 20 });
  });
  $("header svg, nav svg, [class*=logo] svg, a[href='/'] svg").each((i, el) => {
    const svg = $.html(el);
    if (svg.length > 300 && svg.length < 80_000 && i < 3) logos.push({ url: `${url.origin}#inline-svg-${i}`, why: "inline <svg> in header", score: 35, inlineSvg: svg });
  });
  $('link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="mask-icon"]').each((_, el) => {
    const href = abs($(el).attr("href"));
    const sizes = $(el).attr("sizes") ?? "";
    const isSvg = /\.svg(\?|$)/i.test(href);
    if (href) logos.push({ url: href, why: `${$(el).attr("rel")} ${sizes}`.trim(), score: isSvg ? 18 : /180|192|512/.test(sizes) || /apple/.test($(el).attr("rel") ?? "") ? 12 : 5 });
  });

  // Photo candidates.
  const images: Candidate[] = [];
  const og = abs(meta('meta[property="og:image"]'));
  if (og) images.push({ url: og, why: "og:image", score: 30 });
  $("img").each((_, el) => {
    const $el = $(el);
    const srcset = $el.attr("srcset") ?? $el.attr("data-srcset") ?? "";
    const largest = srcset
      .split(",")
      .map((s) => s.trim().split(/\s+/))
      .filter((p) => p[0])
      .sort((a, b) => parseInt(b[1] ?? "0") - parseInt(a[1] ?? "0"))[0]?.[0];
    const src = abs(largest || $el.attr("src") || $el.attr("data-src"));
    if (!src || src.startsWith("data:") || /\.svg(\?|$)|logo|icon|sprite|avatar|badge|pixel|spacer/i.test(src)) return;
    const w = parseInt($el.attr("width") ?? "0");
    if (w && w < 300) return;
    const hero = $el.closest("header, [class*=hero], [class*=banner], main section:first-of-type").length > 0;
    images.push({ url: src, why: `${$el.attr("alt")?.slice(0, 60) || "photo"}`, score: (hero ? 20 : 8) + (w > 800 ? 6 : 0) });
  });

  const stylesheets: string[] = [];
  const fontLinks: string[] = [];
  $('link[rel="stylesheet"], link[rel="preload"][as="style"]').each((_, el) => {
    const href = abs($(el).attr("href"));
    if (!href) return;
    if (/fonts\.googleapis\.com|use\.typekit\.net|fonts\.bunny\.net/.test(href)) fontLinks.push(href);
    else stylesheets.push(href);
  });
  const inlineCss = $("style").map((_, el) => $(el).text()).get().join("\n") + "\n" + $("[style]").map((_, el) => `x{${$(el).attr("style")}}`).get().slice(0, 400).join("\n");

  const socials = new Set<string>();
  const links: string[] = [];
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href") ?? "";
    const s = href.match(SOCIAL);
    if (s && !/sharer|share\?|intent\/tweet|pin\/create/.test(href)) socials.add(`https://${s[0].replace(/^www\./, "")}`.replace(/\/$/, ""));
    else links.push(href);
  });

  const title = $("title").first().text().trim();
  const description = meta('meta[name="description"]') || meta('meta[property="og:description"]');
  const siteName = meta('meta[property="og:site_name"]') || meta('meta[name="application-name"]');
  const themeColor = meta('meta[name="theme-color"]');

  $("script, style, noscript, svg, iframe, template, form select").remove();
  const headings = $("h1, h2, h3")
    .map((_, el) => $(el).text().replace(/\s+/g, " ").trim())
    .get()
    .filter((h) => h.length > 1 && h.length < 160);
  const seen = new Set<string>();
  const blocks: string[] = [];
  $("h1, h2, h3, h4, p, li, blockquote, figcaption, dt, dd, td, button, a.button, [class*=btn], [class*=tagline], [class*=subtitle]").each((_, el) => {
    const $el = $(el);
    // Skip containers whose text is already covered by a child block.
    if ($el.find("p, li, h1, h2, h3, h4").length) return;
    const t = $el.text().replace(/\s+/g, " ").trim();
    if (t.length < 2 || t.length > 1200 || seen.has(t)) return;
    seen.add(t);
    blocks.push(t);
  });

  return {
    doc: { url: url.href, title, description, headings: [...new Set(headings)].slice(0, 40), text: "" },
    blocks,
    links,
    stylesheets,
    inlineCss,
    fontLinks,
    socials: [...socials],
    structured,
    logos,
    images,
    siteName,
    themeColor,
  };
}

// ─── crawl ───────────────────────────────────────────────────────────────────

export async function crawlWebsite(input: string, progress: Progress): Promise<CrawlResult> {
  const warnings: string[] = [];
  const skipped: string[] = [];
  let home = normalizeSite(input);

  progress(`Reading ${home.hostname}`);
  const first = await fetchText(home.href);
  if (first.status >= 400) throw new Error(`${home.href} answered ${first.status}. Check the address.`);
  home = new URL(first.url); // follow redirects (http → https, apex → www)
  home.pathname = home.pathname || "/";

  const robotsTxt = await fetchText(new URL("/robots.txt", home).href, { maxBytes: 300_000 }).catch(() => null);
  const robots = robotsTxt && robotsTxt.status === 200 ? parseRobots(robotsTxt.text) : { disallow: [], allow: [], sitemaps: [] };

  const homePage = parsePage(first.text, home);
  const candidates = new Set<string>();
  for (const h of homePage.links) {
    const u = cleanUrl(h, home);
    if (u) candidates.add(u.href);
  }
  progress("Looking for the pages that say the most about the brand");
  for (const u of await sitemapUrls(home, robots)) {
    const c = cleanUrl(u, home);
    if (c) candidates.add(c.href);
  }
  const allowed = new Set([...candidates].filter((u) => robotsAllows(robots, new URL(u).pathname)));
  const blocked = candidates.size - allowed.size;
  if (blocked) warnings.push(`robots.txt asks crawlers to skip ${blocked} page${blocked === 1 ? "" : "s"}; they were not read.`);

  const targets = pickPages(home, allowed);
  progress(`Reading ${targets.length} pages`);

  const parsed: ParsedPage[] = [homePage];
  const rest = await pool(targets.slice(1), 4, async (u) => {
    const r = await fetchText(u).catch(() => null);
    if (!r || r.status >= 400 || !/html/.test(r.contentType)) {
      skipped.push(u);
      return null;
    }
    return parsePage(r.text, new URL(r.url));
  });
  for (const p of rest) if (p) parsed.push(p);

  // Boilerplate: blocks that appear on most pages (menus, footers) are kept once, from the home page.
  const freq = new Map<string, number>();
  for (const p of parsed) for (const b of new Set(p.blocks)) freq.set(b, (freq.get(b) ?? 0) + 1);
  const boiler = (b: string) => parsed.length >= 4 && (freq.get(b) ?? 0) >= Math.max(3, parsed.length * 0.5);
  const pages: PageDoc[] = parsed.map((p, i) => {
    const kept = i === 0 ? p.blocks : p.blocks.filter((b) => !boiler(b));
    let text = kept.join("\n");
    if (text.length > MAX_PAGE_CHARS) text = text.slice(0, MAX_PAGE_CHARS) + "\n[…trimmed]";
    return { ...p.doc, text };
  });

  const totalText = pages.reduce((n, p) => n + p.text.length, 0);
  if (totalText < 1500)
    warnings.push("Very little text came back. The site may build its pages with JavaScript, so the kit will lean on the repo, captions and notes, and needs a closer review.");

  // CSS evidence: stylesheets from the first few pages, inline styles from all.
  progress("Reading stylesheets for colours and fonts");
  const ev = new Evidence();
  const sheets = [...new Set(parsed.slice(0, 3).flatMap((p) => p.stylesheets))].slice(0, 10);
  let cssBudget = 2_500_000;
  await pool(sheets, 3, async (href) => {
    if (cssBudget <= 0) return;
    const r = await fetchText(href, { maxBytes: 1_200_000 }).catch(() => null);
    if (!r || r.status !== 200) return;
    cssBudget -= r.text.length;
    analyzeCss(r.text, ev, new URL(href).pathname.split("/").pop() || "stylesheet");
  });
  for (const p of parsed) analyzeCss(p.inlineCss, ev, "inline styles");
  fontsFromLinks(parsed.flatMap((p) => p.fontLinks), ev);
  for (const href of [...new Set(parsed.flatMap((p) => p.fontLinks))].filter((h) => /typekit|bunny/.test(h)).slice(0, 2)) {
    const r = await fetchText(href).catch(() => null);
    if (r?.status === 200) analyzeCss(r.text, ev, "Adobe/Bunny Fonts");
  }
  if (homePage.themeColor) ev.addColor(homePage.themeColor, "meta theme-color", 10);

  // Logos: dedupe, add JSON-LD logo.
  const logos = new Map<string, Candidate>();
  for (const p of parsed) for (const l of p.logos) if (!logos.has(l.url) || logos.get(l.url)!.score < l.score) logos.set(l.url, l);
  for (const s of parsed.flatMap((p) => p.structured) as { logo?: unknown }[]) {
    const logo = typeof s.logo === "string" ? s.logo : (s.logo as { url?: string } | undefined)?.url;
    if (logo) logos.set(logo, { url: logo, why: "structured data (JSON-LD) logo", score: 45 });
  }

  const images = new Map<string, Candidate>();
  for (const p of parsed) for (const im of p.images) if (!images.has(im.url)) images.set(im.url, im);

  const structured = parsed.flatMap((p) => p.structured);
  return {
    site: {
      url: home.href,
      pages,
      siteName: homePage.siteName || (structured[0] as { name?: string } | undefined)?.name || "",
      themeColor: homePage.themeColor,
      socials: [...new Set(parsed.flatMap((p) => p.socials))].slice(0, 15),
      structured: structured.slice(0, 5),
      skipped,
    },
    evidence: ev,
    logos: [...logos.values()].sort((a, b) => b.score - a.score).slice(0, 8),
    images: [...images.values()].sort((a, b) => b.score - a.score).slice(0, 48),
    warnings,
  };
}

/** Downloads a candidate (or returns the inline SVG) for saving into the brand's files. */
export async function download(c: Candidate, maxBytes = 8_000_000): Promise<{ body: Buffer; contentType: string } | null> {
  if (c.inlineSvg) {
    const svg = c.inlineSvg.includes("xmlns=") ? c.inlineSvg : c.inlineSvg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    return { body: Buffer.from(svg), contentType: "image/svg+xml" };
  }
  const r = await safeFetch(c.url, { maxBytes, timeoutMs: 20_000 }).catch(() => null);
  if (!r || r.status !== 200 || r.body.length >= maxBytes) return null;
  return { body: r.body, contentType: r.contentType };
}
