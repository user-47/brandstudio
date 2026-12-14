import { renderBible } from "@/lib/brand/bible";
import { getKit, validId } from "@/lib/brand/store";

export const runtime = "nodejs";

/** The kit as a Markdown brand bible, to download or share. */
export async function GET(_req: Request, { params }: { params: Promise<{ brand: string }> }) {
  const { brand } = await params;
  const kit = validId(brand) ? await getKit(brand) : null;
  if (!kit) return new Response("Not found", { status: 404 });
  return new Response(renderBible(kit), {
    headers: { "content-type": "text/markdown; charset=utf-8", "content-disposition": `attachment; filename="${kit.id}-brand-bible.md"` },
  });
}
