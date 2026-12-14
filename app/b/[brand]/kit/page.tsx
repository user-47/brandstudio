import { notFound } from "next/navigation";
import { KitEditor } from "@/components/app/KitEditor";
import { getKit, getSources } from "@/lib/brand/store";
import type { SourceBundle } from "@/lib/ingest/types";

export const metadata = { title: "Brand kit" };

export default async function Page({ params, searchParams }: { params: Promise<{ brand: string }>; searchParams: Promise<{ new?: string }> }) {
  const { brand } = await params;
  const { new: isNew } = await searchParams;
  const kit = await getKit(brand);
  if (!kit) notFound();
  const sources = await getSources<SourceBundle>(brand);
  return <KitEditor initial={kit} logoCandidates={sources?.logos ?? []} warnings={sources?.warnings ?? []} isNew={Boolean(isNew)} />;
}
