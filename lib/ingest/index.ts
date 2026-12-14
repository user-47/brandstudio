import "server-only";
import { addMedia, saveFile, type MediaItem } from "@/lib/brand/store";
import { Evidence } from "./css";
import { readRepo } from "./github";
import { imageInfo, isSvg } from "./image-size";
import { pool } from "./http";
import { crawlWebsite, download, normalizeSite, type Candidate } from "./website";
import type { Progress, SavedAsset, SourceBundle } from "./types";

export interface IngestInput {
  website?: string;
  repo?: string;
  githubToken?: string;
  captions?: string;
  notes?: string;
}

const MAX_LIBRARY = 24;
const MIN_PHOTO_SIDE = 600;

const ext = (body: Buffer, contentType: string) => (isSvg(body, contentType) ? "svg" : imageInfo(body)?.type ?? null);

/**
 * Gathers everything about a brand into one SourceBundle and saves the logo candidates and
 * photos into the brand's files. Either source may fail on its own; the other still counts.
 */
export async function ingest(brandId: string, input: IngestInput, progress: Progress): Promise<SourceBundle> {
  const warnings: string[] = [];
  const evidence = new Evidence();
  const bundle: SourceBundle = { colors: [], fonts: [], logos: [], images: [], warnings, captions: input.captions?.trim() || undefined, notes: input.notes?.trim() || undefined };
  const logoCandidates: { c: Candidate; source: string }[] = [];
  let photoCandidates: Candidate[] = [];

  let repoResult: Awaited<ReturnType<typeof readRepo>> | null = null;
  if (input.repo?.trim()) {
    try {
      repoResult = await readRepo(input.repo, input.githubToken, progress);
      bundle.repo = repoResult.repo;
      warnings.push(...repoResult.warnings);
      evidence.merge(repoResult.evidence, 1.5);
    } catch (err) {
      warnings.push(`Repo: ${(err as Error).message}`);
    }
  }

  const site = input.website?.trim() || repoResult?.repo.homepage || "";
  if (site) {
    try {
      const crawl = await crawlWebsite(normalizeSite(site).href, progress);
      bundle.website = crawl.site;
      warnings.push(...crawl.warnings);
      evidence.merge(crawl.evidence, 1);
      logoCandidates.push(...crawl.logos.map((c) => ({ c, source: "website" })));
      photoCandidates = crawl.images;
    } catch (err) {
      warnings.push(`Website: ${(err as Error).message}`);
    }
  }

  if (!bundle.website && !bundle.repo) throw new Error(warnings.join(" ") || "Add a website or a repo to start from.");

  bundle.colors = evidence.topColors();
  bundle.fonts = evidence.topFonts();

  // Logos: repo files first (original artwork), then what the site shows.
  progress("Saving logo candidates");
  let n = 0;
  for (const l of repoResult?.logos ?? []) {
    const body = await l.fetch();
    const e = body && ext(body, "");
    if (!body || !e) continue;
    const src = await saveFile(brandId, `sources/logo-${++n}.${e}`, body);
    bundle.logos.push({ src, from: `repo: ${l.path}`, why: "logo file in the repo", ...(e !== "svg" ? dimsOf(body) : {}) });
  }
  await pool(logoCandidates.slice(0, 6), 3, async ({ c }) => {
    const got = await download(c, 3_000_000);
    const e = got && ext(got.body, got.contentType);
    if (!got || !e) return;
    const src = await saveFile(brandId, `sources/logo-${++n}.${e}`, got.body);
    bundle.logos.push({ src, from: c.inlineSvg ? "website: inline SVG" : c.url, why: c.why, ...(e !== "svg" ? dimsOf(got.body) : {}) });
  });

  // Photos for the media library: real images from the site, big enough to post.
  if (photoCandidates.length) {
    progress("Collecting photos from the site for the media library");
    const saved: MediaItem[] = [];
    await pool(photoCandidates, 4, async (c, i) => {
      if (saved.length >= MAX_LIBRARY) return;
      const got = await download(c);
      if (!got) return;
      const info = imageInfo(got.body);
      if (!info || info.type === "gif" || Math.max(info.width, info.height) < MIN_PHOTO_SIDE) return;
      const src = await saveFile(brandId, `media/site-${String(i + 1).padStart(2, "0")}.${info.type}`, got.body);
      saved.push({ src, name: c.why, width: info.width, height: info.height, from: c.url });
      bundle.images.push({ src, from: c.url, why: c.why, width: info.width, height: info.height });
    });
    if (saved.length) await addMedia(brandId, saved);
  }

  return bundle;
}

function dimsOf(body: Buffer): Pick<SavedAsset, "width" | "height"> {
  const i = imageInfo(body);
  return i ? { width: i.width, height: i.height } : {};
}
