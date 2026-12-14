import { AiError } from "@/lib/ai";
import { getKit, listInspiration, saveFile, saveInspiration, validId } from "@/lib/brand/store";
import { imageInfo } from "@/lib/ingest/image-size";
import { designLayout, matchDesign } from "@/lib/inspiration/match";
import type { InspirationItem } from "@/lib/studio/reference";

export const runtime = "nodejs";
export const maxDuration = 240;

/** The model takes images up to 5 MB; the page shrinks uploads before sending them. */
const MAX = 5_000_000;
const TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" } as const;

async function brandOf(params: Promise<{ brand: string }>) {
  const { brand } = await params;
  return validId(brand) ? getKit(brand) : null;
}

/** The brand's inspiration board. */
export async function GET(_req: Request, { params }: { params: Promise<{ brand: string }> }) {
  const kit = await brandOf(params);
  if (!kit) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ items: await listInspiration(kit.id) });
}

/** Adds a design the brand likes: saves the image, matches it to the studio's layouts and styles. */
export async function POST(req: Request, { params }: { params: Promise<{ brand: string }> }) {
  const kit = await brandOf(params);
  if (!kit) return Response.json({ error: "Not found" }, { status: 404 });
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Choose an image." }, { status: 400 });
  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.length > MAX) return Response.json({ error: "That image is too big (5 MB max)." }, { status: 400 });
  const info = imageInfo(buf);
  const type = info?.type as keyof typeof TYPES | undefined;
  if (!type || !(type in TYPES)) return Response.json({ error: "Use a JPG, PNG, WebP or GIF." }, { status: 400 });

  try {
    // Two calls side by side: the nearest built-in layout, and a new layout modelled on the reference.
    const image = { mediaType: TYPES[type], data: buf.toString("base64") };
    const [match, layout] = await Promise.all([matchDesign(kit, image, { signal: req.signal }), designLayout(kit, image, { signal: req.signal })]);
    const id = `ref-${Date.now()}`;
    const rel = `inspiration/${id}.${type}`;
    const src = await saveFile(kit.id, rel, buf);
    const item: InspirationItem = { id, src, file: rel, name: file.name.replace(/\.[^.]+$/, "").slice(0, 60) || "Reference", createdAt: new Date().toISOString(), match, layout };
    await saveInspiration(kit.id, [item, ...(await listInspiration(kit.id))]);
    return Response.json({ item });
  } catch (err) {
    if (err instanceof AiError) return Response.json({ error: err.message }, { status: 502 });
    throw err;
  }
}

/** Removes a reference from the board (?id=…). The image file stays, like media uploads. */
export async function DELETE(req: Request, { params }: { params: Promise<{ brand: string }> }) {
  const kit = await brandOf(params);
  if (!kit) return Response.json({ error: "Not found" }, { status: 404 });
  const id = new URL(req.url).searchParams.get("id");
  const items = await listInspiration(kit.id);
  return Response.json({ items: await saveInspiration(kit.id, items.filter((i) => i.id !== id)) });
}
