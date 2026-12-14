import { getKitVersion, listKitVersions, validId } from "@/lib/brand/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ brand: string }> };

/**
 * GET /api/brands/:brand/versions            -> revision summaries, newest first
 * GET /api/brands/:brand/versions?revision=N -> the full kit at that revision
 */
export async function GET(req: Request, { params }: Ctx) {
  const { brand } = await params;
  if (!validId(brand)) return Response.json({ error: "Not found" }, { status: 404 });
  const revision = new URL(req.url).searchParams.get("revision");
  if (revision !== null) {
    const kit = await getKitVersion(brand, Number(revision));
    return kit ? Response.json({ kit }) : Response.json({ error: "Version not found" }, { status: 404 });
  }
  const versions = await listKitVersions(brand);
  return Response.json({
    versions: versions.map((k) => ({ revision: k.revision, updatedAt: k.updatedAt, status: k.status, name: k.name })),
  });
}
