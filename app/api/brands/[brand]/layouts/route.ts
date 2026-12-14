import { addLayout, getKit, listLayouts, removeLayout, setInspirationLayout, validId } from "@/lib/brand/store";
import { LayoutSpecSchema, type CustomLayout } from "@/lib/studio/custom";

export const runtime = "nodejs";

async function brandOf(params: Promise<{ brand: string }>) {
  const { brand } = await params;
  return validId(brand) ? getKit(brand) : null;
}

/** The brand's own layouts. */
export async function GET(_req: Request, { params }: { params: Promise<{ brand: string }> }) {
  const kit = await brandOf(params);
  if (!kit) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ layouts: await listLayouts(kit.id) });
}

/** Saves a layout ({ name, spec, from? }); `from` marks the inspiration item it came from. */
export async function POST(req: Request, { params }: { params: Promise<{ brand: string }> }) {
  const kit = await brandOf(params);
  if (!kit) return Response.json({ error: "Not found" }, { status: 404 });
  const body = (await req.json().catch(() => null)) as { name?: string; spec?: unknown; from?: string } | null;
  const spec = LayoutSpecSchema.safeParse(body?.spec);
  if (!spec.success) return Response.json({ error: "That layout isn't valid." }, { status: 400 });
  const layout: CustomLayout = { id: `lay-${Date.now()}`, name: String(body?.name || spec.data.name).slice(0, 40), spec: spec.data, from: body?.from, createdAt: new Date().toISOString() };
  const layouts = await addLayout(kit.id, layout);
  if (body?.from) await setInspirationLayout(kit.id, body.from, layout.id);
  return Response.json({ layout, layouts });
}

/** Removes a layout (?id=…). Designs already using it keep their copy. */
export async function DELETE(req: Request, { params }: { params: Promise<{ brand: string }> }) {
  const kit = await brandOf(params);
  if (!kit) return Response.json({ error: "Not found" }, { status: 404 });
  const id = new URL(req.url).searchParams.get("id");
  return Response.json({ layouts: await removeLayout(kit.id, id ?? "") });
}
