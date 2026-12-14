import { AiError } from "@/lib/ai";
import { getKit, listInspiration, readBrandFile, updateInspiration, validId } from "@/lib/brand/store";
import { imageInfo } from "@/lib/ingest/image-size";
import { designLayout } from "@/lib/inspiration/match";

export const runtime = "nodejs";
export const maxDuration = 240;

const TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" } as const;

/** "Try again": a new layout from the same reference, optionally told what to change ({ note }). */
export async function POST(req: Request, { params }: { params: Promise<{ brand: string; id: string }> }) {
  const { brand, id } = await params;
  const kit = validId(brand) ? await getKit(brand) : null;
  if (!kit) return Response.json({ error: "Not found" }, { status: 404 });
  const items = await listInspiration(kit.id);
  const item = items.find((i) => i.id === id);
  if (!item?.file) return Response.json({ error: "That design isn't on the board any more." }, { status: 404 });
  const buf = await readBrandFile(kit.id, item.file);
  const type = buf ? (imageInfo(buf)?.type as keyof typeof TYPES | undefined) : undefined;
  if (!buf || !type) return Response.json({ error: "Couldn't read the saved image." }, { status: 500 });
  const { note } = (await req.json().catch(() => ({}))) as { note?: string };
  try {
    const layout = await designLayout(kit, { mediaType: TYPES[type], data: buf.toString("base64") }, { note: String(note ?? "").slice(0, 500), signal: req.signal });
    const next = { ...item, layout, layoutId: undefined };
    await updateInspiration(kit.id, id, (item) => (item.id === id ? next : item));
    return Response.json({ item: next });
  } catch (err) {
    if (err instanceof AiError) return Response.json({ error: err.message }, { status: 502 });
    throw err;
  }
}
