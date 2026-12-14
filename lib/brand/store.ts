import "server-only";
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import { BrandKitSchema, type BrandKit } from "./kit";
import { syncClaimsWithKit } from "./claims";
import type { InspirationItem } from "@/lib/studio/reference";
import type { CustomLayout } from "@/lib/studio/custom";

/**
 * Brand storage. Phase 1 keeps each brand in a folder on disk:
 *   data/brands/<id>/kit.json       the Brand Kit
 *   data/brands/<id>/sources.json   what ingestion found (for re-runs and debugging)
 *   data/brands/<id>/files/…        logos, media library, uploads
 * Everything goes through these functions, so a Supabase version can replace this file without
 * touching routes or pages (see PLAN.md, Phase 2).
 */
const ROOT = path.resolve(process.env.BRAND_DATA_DIR || path.join(process.cwd(), "data"), "brands");

const ID = /^[a-z0-9][a-z0-9-]{0,47}$/;
export const validId = (id: string) => ID.test(id);

function dir(id: string) {
  if (!validId(id)) throw new Error("Invalid brand id");
  return path.join(ROOT, id);
}

// Locks live outside brand folders so deleting a brand cannot unlink the lock a waiter is using.
function lockRoot() {
  return path.join(ROOT, ".locks");
}

function lockFile(id: string) {
  return path.join(lockRoot(), `${id}.lock`);
}

/** Resolves a path inside a brand's files folder, refusing anything that escapes it. */
function filePath(id: string, rel: string) {
  const base = path.join(dir(id), "files");
  const full = path.resolve(base, rel);
  if (!full.startsWith(base + path.sep)) throw new Error("Invalid file path");
  return full;
}

export const fileUrl = (id: string, rel: string) => `/api/brands/${id}/files/${rel.split("/").map(encodeURIComponent).join("/")}`;

export async function listBrands(): Promise<BrandKit[]> {
  const ids = await readdir(ROOT).catch(() => [] as string[]);
  const kits = await Promise.all(ids.filter(validId).map((id) => getKit(id).catch(() => null)));
  return kits.filter((k): k is BrandKit => Boolean(k)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function brandExists(id: string) {
  return stat(dir(id)).then(
    () => true,
    () => false,
  );
}

/** Atomically reserves a free id by creating its folder; concurrent callers get different ids. */
export async function claimBrandId(base: string) {
  await mkdir(ROOT, { recursive: true });
  const stem = base.slice(0, 40) || "brand";
  for (let i = 1; ; i++) {
    const id = i === 1 ? stem : `${stem}-${i}`;
    try {
      await mkdir(dir(id));
      return id;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
}

export async function getKit(id: string): Promise<BrandKit | null> {
  const raw = await readFile(path.join(dir(id), "kit.json"), "utf8").catch(() => null);
  if (!raw) return null;
  return BrandKitSchema.parse(JSON.parse(raw));
}

function versionDir(id: string) {
  return path.join(dir(id), "versions");
}

function versionFile(id: string, revision: number) {
  return path.join(versionDir(id), `${revision}.json`);
}

/**
 * OS-level exclusive lock. The kernel releases it if the holder dies, so stale-lock recovery
 * cannot race a replacement lock the way mkdir/rename takeover can.
 */
function acquireSaveLock(lockFile: string): Promise<() => void> {
  return new Promise((resolve, reject) => {
    const child = spawn("flock", ["-x", "-w", "15", lockFile, "-c", "printf 'locked\\n'; read _"], {
      stdio: ["pipe", "pipe", "inherit"],
    });
    let ready = false;
    let settled = false;
    child.stdin.on("error", () => {});
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(error);
    };
    child.once("error", fail);
    child.once("exit", (code) => {
      if (!ready) fail(new Error(`Could not acquire save lock (flock exited ${code}).`));
    });
    child.stdout.on("data", (chunk: Buffer) => {
      if (ready || !chunk.toString().includes("locked")) return;
      ready = true;
      settled = true;
      resolve(() => {
        if (child.exitCode === null && child.stdin.writable) {
          child.stdin.write("release\n");
          child.stdin.end();
        }
      });
    });
  });
}

/** Serializes kit saves and deletes across requests/processes so revision writes cannot race. */
async function withSaveLock<T>(id: string, fn: () => Promise<T>): Promise<T> {
  if (!validId(id)) throw new Error("Invalid brand id");
  await mkdir(lockRoot(), { recursive: true });
  const release = await acquireSaveLock(lockFile(id));
  try {
    return await fn();
  } finally {
    release();
  }
}

/** Writes JSON to a temp file and renames it, so readers never see a partial file. */
async function writeJsonAtomic(file: string, value: unknown) {
  const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2)}`;
  try {
    await writeFile(tmp, JSON.stringify(value, null, 2));
    await rename(tmp, file);
  } finally {
    await rm(tmp, { force: true }).catch(() => {});
  }
}

export class RevisionConflictError extends Error {
  constructor() {
    super("This kit changed since you opened it. Reload the latest revision before saving.");
    this.name = "RevisionConflictError";
  }
}

export class BrandMissingError extends Error {
  constructor() {
    super("This brand no longer exists.");
    this.name = "BrandMissingError";
  }
}

/** File writes must not recreate a brand folder after a delete. */
async function assertBrandDir(id: string) {
  const exists = await stat(dir(id)).then(
    () => true,
    () => false,
  );
  if (!exists) throw new BrandMissingError();
}

/** Reads/writes for callers that already hold the brand lock. */
async function readJsonUnlocked<T>(id: string, rel: string): Promise<T | null> {
  const raw = await readFile(filePath(id, rel), "utf8").catch(() => null);
  if (!raw) return null;
  return JSON.parse(raw) as T;
}

async function writeJsonUnlocked(id: string, rel: string, value: unknown) {
  const full = filePath(id, rel);
  await mkdir(path.dirname(full), { recursive: true });
  await writeJsonAtomic(full, value);
}

/** Every saved revision, newest first. The current kit is always the highest revision. */
export async function listKitVersions(id: string): Promise<BrandKit[]> {
  const current = await getKit(id);
  const names = await readdir(versionDir(id)).catch(() => [] as string[]);
  const revisions = names
    .map((n) => /^(\d+)\.json$/.exec(n)?.[1])
    .filter((n): n is string => Boolean(n))
    .map(Number)
    .filter((revision) => !current || revision <= current.revision)
    .sort((a, b) => b - a);
  const kits = await Promise.all(
    revisions.map(async (revision) => {
      const raw = await readFile(versionFile(id, revision), "utf8").catch(() => null);
      if (!raw) return null;
      try {
        return BrandKitSchema.parse(JSON.parse(raw));
      } catch {
        return null;
      }
    }),
  );
  const saved = kits.filter((k): k is BrandKit => k !== null && k.id === id);
  if (current && !saved.some((k) => k.revision === current.revision)) return [current, ...saved];
  return saved;
}

export async function getKitVersion(id: string, revision: number): Promise<BrandKit | null> {
  if (!Number.isInteger(revision) || revision < 1) return null;
  const current = await getKit(id);
  if (!current || revision > current.revision) return null;
  if (revision === current.revision) return current;
  const raw = await readFile(versionFile(id, revision), "utf8").catch(() => null);
  if (!raw) return null;
  try {
    const kit = BrandKitSchema.parse(JSON.parse(raw));
    return kit.id === id && kit.revision === revision ? kit : null;
  } catch {
    return null;
  }
}

export async function saveKit(
  kit: BrandKit,
  expectedRevision?: number,
  options?: { requireExistingDir?: boolean },
): Promise<BrandKit> {
  return withSaveLock(kit.id, async () => {
    if (options?.requireExistingDir) await assertBrandDir(kit.id);
    const previous = await getKit(kit.id).catch(() => null);
    if (expectedRevision !== undefined && previous?.revision !== expectedRevision) {
      throw new RevisionConflictError();
    }
    const revision = previous ? previous.revision + 1 : 1;
    // Every save path (kit editor, logo upload, onboarding) reconciles claims, so a legacy kit
    // cannot keep bypassing review just because it has no registry yet.
    const claims = syncClaimsWithKit(kit, kit.claims);
    const clean = BrandKitSchema.parse({ ...kit, claims, revision, updatedAt: new Date().toISOString() });
    await mkdir(dir(clean.id), { recursive: true });
    // A kit written before versioning existed gets its current state preserved as revision 1
    // before the next save moves it forward.
    if (previous) {
      await mkdir(versionDir(clean.id), { recursive: true });
      const previousFile = versionFile(clean.id, previous.revision);
      const exists = await stat(previousFile).then(
        () => true,
        () => false,
      );
      if (!exists) await writeJsonAtomic(previousFile, previous);
    }
    await mkdir(versionDir(clean.id), { recursive: true });
    // Snapshot first, then atomically swap the current pointer. A crash can leave an unused
    // snapshot, but never a current kit without its snapshot; history filters future orphans.
    await writeJsonAtomic(versionFile(clean.id, clean.revision), clean);
    await writeJsonAtomic(path.join(dir(clean.id), "kit.json"), clean);
    return clean;
  });
}

/** Creates the folder for a multi-step ingest before it starts writing files. */
export async function ensureBrandDir(id: string) {
  await withSaveLock(id, async () => {
    await mkdir(dir(id), { recursive: true });
  });
}

export async function saveSources(id: string, sources: unknown) {
  await withSaveLock(id, async () => {
    await assertBrandDir(id);
    await writeFile(path.join(dir(id), "sources.json"), JSON.stringify(sources, null, 2));
  });
}

export async function getSources<T>(id: string): Promise<T | null> {
  const raw = await readFile(path.join(dir(id), "sources.json"), "utf8").catch(() => null);
  return raw ? (JSON.parse(raw) as T) : null;
}

export async function deleteBrand(id: string) {
  await withSaveLock(id, async () => {
    await rm(dir(id), { recursive: true, force: true });
  });
}

/** Strips scripts, event handlers and external references from an SVG before it's stored. */
export function sanitizeSvg(svg: string) {
  return svg
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|xlink:href)\s*=\s*("|')\s*javascript:[^"']*\2/gi, "");
}

export async function saveFile(id: string, rel: string, data: Buffer | string): Promise<string> {
  return withSaveLock(id, async () => {
    await assertBrandDir(id);
    const full = filePath(id, rel);
    await mkdir(path.dirname(full), { recursive: true });
    const body = rel.toLowerCase().endsWith(".svg") ? sanitizeSvg(data.toString()) : data;
    await writeFile(full, body);
    return fileUrl(id, rel);
  });
}

export async function readBrandFile(id: string, rel: string): Promise<Buffer | null> {
  return readFile(filePath(id, rel)).catch(() => null);
}

export interface MediaItem {
  src: string;
  name: string;
  width: number;
  height: number;
  from: string;
}

/** The media library index (files/media/index.json), newest first. */
export async function listMedia(id: string): Promise<MediaItem[]> {
  const raw = await readBrandFile(id, "media/index.json");
  return raw ? (JSON.parse(raw.toString()) as MediaItem[]) : [];
}

export async function addMedia(id: string, items: MediaItem[]) {
  return withSaveLock(id, async () => {
    await assertBrandDir(id);
    const current = (await readJsonUnlocked<MediaItem[]>(id, "media/index.json")) ?? [];
    const seen = new Set(current.map((m) => m.src));
    const next = [...items.filter((m) => !seen.has(m.src)), ...current];
    await writeJsonUnlocked(id, "media/index.json", next);
    return next;
  });
}

/** Replaces the media library index (used when a brand source re-syncs its photos). */
export async function setMedia(id: string, items: MediaItem[]) {
  return withSaveLock(id, async () => {
    await assertBrandDir(id);
    await writeJsonUnlocked(id, "media/index.json", items);
    return items;
  });
}

/** The inspiration board (files/inspiration/index.json): designs the brand likes, newest first. */
export async function listInspiration(id: string): Promise<InspirationItem[]> {
  const raw = await readBrandFile(id, "inspiration/index.json");
  return raw ? (JSON.parse(raw.toString()) as InspirationItem[]) : [];
}

export async function saveInspiration(id: string, items: InspirationItem[]) {
  return withSaveLock(id, async () => {
    await assertBrandDir(id);
    await writeJsonUnlocked(id, "inspiration/index.json", items);
    return items;
  });
}

export async function addInspiration(id: string, item: InspirationItem) {
  return withSaveLock(id, async () => {
    await assertBrandDir(id);
    const current = (await readJsonUnlocked<InspirationItem[]>(id, "inspiration/index.json")) ?? [];
    const next = [item, ...current];
    await writeJsonUnlocked(id, "inspiration/index.json", next);
    return next;
  });
}

export async function updateInspiration(id: string, itemId: string, update: (item: InspirationItem) => InspirationItem) {
  return withSaveLock(id, async () => {
    await assertBrandDir(id);
    const current = (await readJsonUnlocked<InspirationItem[]>(id, "inspiration/index.json")) ?? [];
    const next = current.map((item) => (item.id === itemId ? update(item) : item));
    await writeJsonUnlocked(id, "inspiration/index.json", next);
    return next;
  });
}

export async function removeInspiration(id: string, itemId: string) {
  return withSaveLock(id, async () => {
    await assertBrandDir(id);
    const current = (await readJsonUnlocked<InspirationItem[]>(id, "inspiration/index.json")) ?? [];
    const next = current.filter((item) => item.id !== itemId);
    await writeJsonUnlocked(id, "inspiration/index.json", next);
    return next;
  });
}

/** The brand's own layouts, made from designs it liked (files/layouts/index.json), newest first. */
export async function listLayouts(id: string): Promise<CustomLayout[]> {
  const raw = await readBrandFile(id, "layouts/index.json");
  return raw ? (JSON.parse(raw.toString()) as CustomLayout[]) : [];
}

export async function saveLayouts(id: string, layouts: CustomLayout[]) {
  return withSaveLock(id, async () => {
    await assertBrandDir(id);
    await writeJsonUnlocked(id, "layouts/index.json", layouts);
    return layouts;
  });
}

export async function addLayout(id: string, layout: CustomLayout) {
  return withSaveLock(id, async () => {
    await assertBrandDir(id);
    const current = (await readJsonUnlocked<CustomLayout[]>(id, "layouts/index.json")) ?? [];
    const next = [layout, ...current];
    await writeJsonUnlocked(id, "layouts/index.json", next);
    return next;
  });
}

export async function removeLayout(id: string, layoutId: string) {
  return withSaveLock(id, async () => {
    await assertBrandDir(id);
    const current = (await readJsonUnlocked<CustomLayout[]>(id, "layouts/index.json")) ?? [];
    const next = current.filter((layout) => layout.id !== layoutId);
    await writeJsonUnlocked(id, "layouts/index.json", next);
    return next;
  });
}

/** Sets the saved layout id on an inspiration item without losing concurrent board updates. */
export async function setInspirationLayout(id: string, fromId: string, layoutId: string) {
  return withSaveLock(id, async () => {
    await assertBrandDir(id);
    const current = (await readJsonUnlocked<InspirationItem[]>(id, "inspiration/index.json")) ?? [];
    const next = current.map((item) => (item.id === fromId ? { ...item, layoutId } : item));
    await writeJsonUnlocked(id, "inspiration/index.json", next);
    return next;
  });
}
