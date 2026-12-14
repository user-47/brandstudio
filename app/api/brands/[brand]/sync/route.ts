import { validId } from "@/lib/brand/store";
import { sourceConfigured, syncFromSource } from "@/lib/brand/source";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Pulls the brand's kit, logo and photos from its source (BRAND_SOURCE). */
export async function POST(_req: Request, { params }: { params: Promise<{ brand: string }> }) {
  const { brand } = await params;
  if (!validId(brand)) return Response.json({ error: "Not found" }, { status: 404 });
  if (!sourceConfigured()) return Response.json({ error: "No brand source is set up for this studio." }, { status: 400 });
  try {
    const { kit, media } = await syncFromSource(brand);
    return Response.json({ kit, media });
  } catch (err) {
    console.error("[sync]", err);
    return Response.json({ error: (err as Error).message || "Couldn't sync from the brand source." }, { status: 502 });
  }
}
