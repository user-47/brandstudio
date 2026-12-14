import { listMedia, validId } from "@/lib/brand/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ brand: string }> }) {
  const { brand } = await params;
  if (!validId(brand)) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ media: await listMedia(brand) });
}
