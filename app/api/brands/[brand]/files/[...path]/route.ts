import { readBrandFile, validId } from "@/lib/brand/store";

export const runtime = "nodejs";

const TYPES: Record<string, string> = {
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  mov: "video/quicktime",
  json: "application/json",
};

/** Serves a brand's files (logos, media). Same origin, so canvases can draw and export them. */
export async function GET(_req: Request, { params }: { params: Promise<{ brand: string; path: string[] }> }) {
  const { brand, path } = await params;
  if (!validId(brand)) return new Response("Not found", { status: 404 });
  const rel = path.map(decodeURIComponent).join("/");
  const body = await readBrandFile(brand, rel).catch(() => null);
  if (!body) return new Response("Not found", { status: 404 });
  const ext = rel.split(".").pop()?.toLowerCase() ?? "";
  return new Response(new Uint8Array(body), {
    headers: {
      "content-type": TYPES[ext] ?? "application/octet-stream",
      "cache-control": "private, max-age=3600",
      "x-content-type-options": "nosniff",
      // Files are client material: never let one run script if opened directly.
      "content-security-policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
    },
  });
}
