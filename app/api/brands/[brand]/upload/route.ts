import { addMedia, getKit, RevisionConflictError, saveFile, saveKit, validId } from "@/lib/brand/store";
import { imageInfo, isSvg } from "@/lib/ingest/image-size";
import { KIT_MANAGED_MESSAGE, lockedBrand } from "@/lib/brand/lock";

export const runtime = "nodejs";

const MAX = 15_000_000;

/**
 * Uploads into a brand: kind=logo (the logo, or logo-dark for the on-dark version) or
 * kind=media (photos for the library). Images only; SVG for logos.
 */
export async function POST(req: Request, { params }: { params: Promise<{ brand: string }> }) {
  const { brand } = await params;
  const kit = validId(brand) ? await getKit(brand) : null;
  if (!kit) return Response.json({ error: "Not found" }, { status: 404 });
  const form = await req.formData();
  const kind = String(form.get("kind") ?? "media");
  const files = form.getAll("file").filter((f): f is File => f instanceof File);
  if (!files.length) return Response.json({ error: "Choose a file." }, { status: 400 });

  if (kind === "logo" || kind === "logo-dark") {
    if (lockedBrand() === brand) return Response.json({ error: KIT_MANAGED_MESSAGE }, { status: 403 });
    const f = files[0];
    const buf = Buffer.from(await f.arrayBuffer());
    if (buf.length > MAX) return Response.json({ error: "That file is too big (15 MB max)." }, { status: 400 });
    const ext = isSvg(buf, f.type) ? "svg" : imageInfo(buf)?.type;
    if (!ext || ext === "gif" || ext === "jpg") return Response.json({ error: "Use an SVG or a transparent PNG/WebP for the logo." }, { status: 400 });
    const src = await saveFile(brand, `logo/${kind}-${Date.now()}.${ext}`, buf);
    const logo = kind === "logo" ? { onDark: "white" as const, ...kit.logo, src } : { src: kit.logo?.src ?? src, ...kit.logo, darkSrc: src, onDark: "custom" as const };
    try {
      const saved = await saveKit({ ...kit, logo }, kit.revision);
      return Response.json({ kit: saved });
    } catch (error) {
      if (error instanceof RevisionConflictError) return Response.json({ error: error.message }, { status: 409 });
      throw error;
    }
  }

  const added = [];
  for (const f of files.slice(0, 30)) {
    const buf = Buffer.from(await f.arrayBuffer());
    if (buf.length > MAX) continue;
    const info = imageInfo(buf);
    if (!info) continue;
    const name = f.name.replace(/\.[^.]+$/, "").slice(0, 60) || "upload";
    const src = await saveFile(brand, `media/up-${Date.now()}-${added.length}.${info.type}`, buf);
    added.push({ src, name, width: info.width, height: info.height, from: "upload" });
  }
  if (!added.length) return Response.json({ error: "No usable images (JPG, PNG, WebP; 15 MB max each)." }, { status: 400 });
  return Response.json({ media: await addMedia(brand, added) });
}
