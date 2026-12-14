import { BrandKitSchema } from "@/lib/brand/kit";
import { applyClaimReview, syncClaimsWithKit } from "@/lib/brand/claims";
import { applyEvidenceReview, evidenceInputs, markEvidenceStale } from "@/lib/brand/evidence";
import { deleteBrand, getKit, RevisionConflictError, saveKit, validId } from "@/lib/brand/store";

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
  const body = (await req.json().catch(() => null)) as unknown;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const raw = body as Record<string, unknown>;
  const expectedRevision = typeof raw.revision === "number" && Number.isInteger(raw.revision) ? raw.revision : null;
  if (expectedRevision === null) {
    return Response.json({ error: "A numeric revision is required so a stale editor cannot overwrite newer changes." }, { status: 400 });
  }
  const parsed = BrandKitSchema.safeParse({
    ...raw,
    id: current.id,
    createdAt: current.createdAt,
    sources: current.sources,
    schemaVersion: current.schemaVersion,
    revision: current.revision,
    // The client can review claims, but it cannot rewrite evidence or provenance.
    claims: current.claims,
    evidence: current.evidence,
  });
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return Response.json({ error: `${i?.path.join(".")}: ${i?.message}` }, { status: 400 });
  }
  const reviewed = applyClaimReview(current.claims, raw.claims);
  // Always reconcile: editing an older kit with no claims yet backfills its claim-backed fields
  // as proposed, so unreviewed text cannot slip into the brand bible as legacy content.
  const claims = syncClaimsWithKit(parsed.data, reviewed);
  const reviewedEvidence = applyEvidenceReview(current.evidence, raw.evidence);
  const evidence = markEvidenceStale(reviewedEvidence, evidenceInputs(current) !== evidenceInputs(parsed.data));
  try {
    return Response.json({ kit: await saveKit({ ...parsed.data, claims, evidence }, expectedRevision) });
  } catch (error) {
    if (error instanceof RevisionConflictError) return Response.json({ error: error.message }, { status: 409 });
    throw error;
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { brand } = await params;
  if (!validId(brand)) return Response.json({ error: "Not found" }, { status: 404 });
  await deleteBrand(brand);
  return Response.json({ ok: true });
}
