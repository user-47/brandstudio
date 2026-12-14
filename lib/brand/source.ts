import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { syncClaimsWithKit } from "./claims";
import { lockedBrand } from "./lock";
import { BrandKitSchema, ColorSchema, type BrandKit, type SourceRef } from "./kit";
import { ensureBrandDir, getKit, listMedia, saveFile, saveKit, setMedia, type MediaItem } from "./store";
import { imageInfo, isSvg } from "@/lib/ingest/image-size";
import { USER_AGENT } from "@/lib/ingest/http";

/**
 * A brand's own source: a manifest (e.g. studio-kit.json) kept next to the brand's design
 * files, so the brand team edits one place and the studio syncs from it. The kit it produces is
 * approved as written: the source is the reviewed truth.
 *
 * Env:
 *   BRAND_SOURCE   where the manifest is:
 *                    a local path               E:/Brand/studio-kit.json
 *                    or a GitHub file           github:owner/repo@branch/path/to/studio-kit.json
 *                  (private repos read with GITHUB_TOKEN, Contents: read-only)
 *
 * Every path inside the manifest is relative to the manifest's folder.
 */

const ColorRef = z.object({
  name: z.string(),
  role: ColorSchema.shape.role,
  /** A colour token from the manifest's tokens file… */
  token: z.string().optional(),
  /** …and which theme's value, when the token has one per theme. */
  theme: z.string().optional(),
  /** Or a hex value given directly. */
  hex: z.string().optional(),
  evidence: z.string().optional(),
});

const FontRef = z.object({
  /** A family from the tokens file's type.families (the first name in its stack is used)… */
  token: z.string().optional(),
  /** …or a Google Fonts family name. */
  family: z.string().optional(),
  weight: z.number().int(),
  uppercase: z.boolean().default(false),
});

export const ManifestSchema = z.object({
  id: z.string(),
  /** How the studio names the source to people, e.g. "Backstage › brand/". */
  label: z.string().default("the brand's source"),
  /** A tokens file: { color: { tokens: [{ name, value }] }, type: { families: { display, body } } }. */
  tokens: z.string().optional(),
  palette: z.array(ColorRef).min(3),
  fonts: z.object({ display: FontRef, body: FontRef }),
  logo: z.object({ src: z.string(), darkSrc: z.string().optional(), onDark: z.enum(["white", "original", "custom"]).default("white") }).optional(),
  /** Photos for the media library. The source owns the library: on sync it holds these plus uploads. */
  media: z.array(z.object({ src: z.string(), name: z.string() })).default([]),
  /** Markdown files passed to the engine as the brand team's notes, in order. */
  brief: z.array(z.string()).default([]),
  /** The kit's words: name, handles, identity, voice, pillars, rules, platforms, notes, visual (feel, photography, corners, style). */
  kit: z.record(z.string(), z.unknown()),
});

export type Manifest = z.infer<typeof ManifestSchema>;

interface Reader {
  /** The manifest's own location, for provenance. */
  where: string;
  manifest(): Promise<Buffer>;
  read(rel: string): Promise<Buffer>;
}

export function sourceConfigured() {
  return Boolean(process.env.BRAND_SOURCE?.trim());
}

const GITHUB = /^github:([\w.-]+)\/([\w.-]+)@([^/]+)\/(.+)$/;

function reader(spec: string): Reader {
  const gh = GITHUB.exec(spec);
  if (gh) {
    const [, owner, repo, ref, file] = gh;
    const dir = path.posix.dirname(file);
    return {
      where: `github.com/${owner}/${repo}/${file} (${ref})`,
      manifest() {
        return this.read(path.posix.basename(file));
      },
      async read(rel) {
        const full = path.posix.normalize(path.posix.join(dir, rel));
        if (full.startsWith("../") || full === "..") throw new Error(`"${rel}" is outside the repo.`);
        const token = process.env.GITHUB_TOKEN;
        const url = `https://api.github.com/repos/${owner}/${repo}/contents/${full.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(ref)}`;
        const r = await fetch(url, {
          headers: { "user-agent": USER_AGENT, accept: "application/vnd.github.raw", "x-github-api-version": "2022-11-28", ...(token ? { authorization: `Bearer ${token}` } : {}) },
          signal: AbortSignal.timeout(30_000),
          cache: "no-store",
        });
        if (!r.ok) throw new Error(`Couldn't read ${full} from GitHub (${r.status}).${r.status === 404 && !token ? " Set GITHUB_TOKEN for a private repo." : ""}`);
        return Buffer.from(await r.arrayBuffer());
      },
    };
  }
  const file = path.resolve(spec);
  const dir = path.dirname(file);
  return {
    where: file,
    manifest() {
      return this.read(path.basename(file));
    },
    async read(rel) {
      return readFile(path.resolve(dir, rel)).catch(() => {
        throw new Error(`Couldn't read ${rel} next to ${file}.`);
      });
    },
  };
}

type TokenFile = { color?: { tokens?: { name: string; value: unknown }[] }; type?: { families?: Record<string, string> } };

function tokenHex(tokens: TokenFile | null, ref: z.infer<typeof ColorRef>): string {
  if (ref.hex) return ref.hex;
  const t = tokens?.color?.tokens?.find((x) => x.name === ref.token);
  if (!t) throw new Error(`Colour token "${ref.token}" isn't in the tokens file.`);
  const value = typeof t.value === "string" ? t.value : ref.theme && t.value && typeof t.value === "object" ? (t.value as Record<string, unknown>)[ref.theme] : undefined;
  if (typeof value !== "string" || !/^#[0-9a-fA-F]{6}$/.test(value)) throw new Error(`Colour token "${ref.token}"${ref.theme ? ` (${ref.theme})` : ""} isn't a 6-digit hex colour.`);
  return value.toUpperCase();
}

function fontFamily(tokens: TokenFile | null, ref: z.infer<typeof FontRef>): string {
  if (ref.family) return ref.family;
  const stack = ref.token ? tokens?.type?.families?.[ref.token] : undefined;
  const first = stack?.split(",")[0]?.trim().replace(/^["']|["']$/g, "");
  if (!first) throw new Error(`Font "${ref.token}" isn't in the tokens file.`);
  return first;
}

const fileSlug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50) || "photo";

let firstSync: Promise<BrandKit | null> | null = null;

/**
 * The kit for a page: in single-brand mode a brand that isn't here yet is brought in from its
 * source once (layouts and pages render in parallel, so they share one sync).
 */
export async function loadKit(id: string): Promise<BrandKit | null> {
  const kit = await getKit(id).catch(() => null);
  if (kit || lockedBrand() !== id || !sourceConfigured()) return kit;
  firstSync ??= syncFromSource(id)
    .then((r) => r.kit)
    .finally(() => {
      firstSync = null;
    });
  return firstSync;
}

export interface SyncResult {
  kit: BrandKit;
  media: MediaItem[];
}

/** Reads the brand's source and makes it the current kit, logo and source photos. */
export async function syncFromSource(expectId?: string): Promise<SyncResult> {
  const spec = process.env.BRAND_SOURCE?.trim();
  if (!spec) throw new Error("No brand source is set up (BRAND_SOURCE).");
  const src = reader(spec);
  const manifest = ManifestSchema.parse(JSON.parse((await src.manifest()).toString("utf8")));
  if (expectId && manifest.id !== expectId) throw new Error(`The brand source is for "${manifest.id}", not "${expectId}".`);
  const id = manifest.id;
  const tokens = manifest.tokens ? (JSON.parse((await src.read(manifest.tokens)).toString("utf8")) as TokenFile) : null;
  const provenance: SourceRef = { kind: "manual", label: manifest.label, path: src.where };

  await ensureBrandDir(id);

  let logo: BrandKit["logo"] = null;
  if (manifest.logo) {
    const save = async (rel: string, name: string) => {
      const buf = await src.read(rel);
      const ext = isSvg(buf, "") ? "svg" : imageInfo(buf)?.type;
      if (!ext) throw new Error(`The logo ${rel} isn't an SVG or image.`);
      return saveFile(id, `source/${name}.${ext}`, buf);
    };
    const main = await save(manifest.logo.src, "logo");
    const dark = manifest.logo.darkSrc ? await save(manifest.logo.darkSrc, "logo-dark") : undefined;
    logo = { src: main, ...(dark ? { darkSrc: dark } : {}), onDark: dark ? "custom" : manifest.logo.onDark };
  }

  const fromSource: MediaItem[] = [];
  for (const m of manifest.media) {
    const buf = await src.read(m.src);
    const info = imageInfo(buf);
    if (!info) throw new Error(`${m.src} isn't a JPG, PNG, WebP or GIF.`);
    const url = await saveFile(id, `media/source-${fileSlug(m.name)}.${info.type}`, buf);
    fromSource.push({ src: url, name: m.name, width: info.width, height: info.height, from: "source" });
  }

  const briefParts: string[] = [];
  for (const rel of manifest.brief) briefParts.push((await src.read(rel)).toString("utf8").trim());

  const words = manifest.kit as Record<string, unknown> & { visual?: Record<string, unknown> };
  const current = await getKit(id).catch(() => null);
  const now = new Date().toISOString();
  const draft = BrandKitSchema.parse({
    ...words,
    visual: {
      ...(words.visual ?? {}),
      palette: manifest.palette.map((c) => ({ hex: tokenHex(tokens, c), name: c.name, role: c.role, evidence: c.evidence ?? (c.token ? `${c.token}${c.theme ? ` (${c.theme})` : ""} in ${manifest.tokens}` : "brand source") })),
      display: { family: fontFamily(tokens, manifest.fonts.display), weight: manifest.fonts.display.weight, original: "", uppercase: manifest.fonts.display.uppercase },
      body: { family: fontFamily(tokens, manifest.fonts.body), weight: manifest.fonts.body.weight, original: "", uppercase: false },
      logoUrl: "",
    },
    id,
    createdAt: current?.createdAt ?? now,
    updatedAt: now,
    revision: current?.revision ?? 1,
    sources: { notes: manifest.label, pages: [], repoFiles: [] },
    logo,
    brief: briefParts.join("\n\n---\n\n"),
    status: "approved",
    claims: [],
    evidence: [],
  });
  // Facts written in the source were reviewed there, so they arrive approved.
  draft.claims = syncClaimsWithKit(draft, []).map((c) => ({ ...c, status: "approved" as const, supported: true, sources: [provenance] }));

  const kit = await saveKit(draft, current?.revision);
  const uploads = (await listMedia(id)).filter((m) => m.from === "upload");
  const media = await setMedia(id, [...fromSource, ...uploads]);
  return { kit, media };
}
