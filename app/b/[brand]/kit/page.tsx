import { notFound } from "next/navigation";
import { KitEditor } from "@/components/app/KitEditor";
import { lockedBrand } from "@/lib/brand/lock";
import { loadKit } from "@/lib/brand/source";
import { getSources } from "@/lib/brand/store";
import type { SourceBundle } from "@/lib/ingest/types";

export const metadata = { title: "Brand kit" };

export default async function Page({ params, searchParams }: { params: Promise<{ brand: string }>; searchParams: Promise<{ new?: string }> }) {
  const { brand } = await params;
  const { new: isNew } = await searchParams;
  const kit = await loadKit(brand);
  if (!kit) notFound();
  const sources = await getSources<SourceBundle>(brand);
  const managed = lockedBrand() === kit.id ? { source: kit.sources.notes || "the brand's source" } : null;
  return <KitEditor initial={kit} logoCandidates={sources?.logos ?? []} warnings={sources?.warnings ?? []} isNew={Boolean(isNew)} managed={managed} />;
}
