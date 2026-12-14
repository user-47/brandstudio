import { z } from "zod";
import { getKit, validId } from "@/lib/brand/store";
import { ContentPackSchema } from "@/lib/engine/schema";
import { validatePack } from "@/lib/engine/validate";

export const runtime = "nodejs";

const Body = z.object({ pack: ContentPackSchema });

/** Runs the deterministic content-pack preflight without generating or saving anything. */
export async function POST(req: Request, { params }: { params: Promise<{ brand: string }> }) {
  const { brand } = await params;
  if (!validId(brand) || !(await getKit(brand))) return Response.json({ error: "Brand not found." }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid content pack." }, { status: 400 });
  return Response.json({ issues: validatePack(parsed.data.pack) });
}
