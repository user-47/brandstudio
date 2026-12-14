import { BrandKitSchema } from "@/lib/brand/kit";
import { deleteBrand, getKit, saveKit, validId } from "@/lib/brand/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ brand: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { brand } = await params;
  const kit = validId(brand) ? await getKit(brand) : null;
  return kit ? Response.json({ kit }) : Response.json({ error: "Not found" }, { status: 404 });
}

/** Saves an edited kit. The id and creation date can't change. */
export async function PUT(req: Request, { params }: Ctx) {
  const { brand } = await params;
  const current = validId(brand) ? await getKit(brand) : null;
  if (!current) return Response.json({ error: "Not found" }, { status: 404 });
  const parsed = BrandKitSchema.safeParse({ ...(await req.json().catch(() => ({}))), id: current.id, createdAt: current.createdAt, sources: current.sources });
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return Response.json({ error: `${i?.path.join(".")}: ${i?.message}` }, { status: 400 });
  }
  return Response.json({ kit: await saveKit(parsed.data) });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { brand } = await params;
  if (!validId(brand)) return Response.json({ error: "Not found" }, { status: 404 });
  await deleteBrand(brand);
  return Response.json({ ok: true });
}
