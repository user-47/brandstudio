import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { BrandProvider, type BrandSummary } from "@/components/studio/BrandContext";
import { StudioShell } from "@/components/studio/StudioShell";
import { lockedBrand } from "@/lib/brand/lock";
import { loadKit } from "@/lib/brand/source";
import { getKit, listMedia, validId } from "@/lib/brand/store";
import { syncClaimsWithKit } from "@/lib/brand/claims";
import { themeFromKit } from "@/lib/brand/theme";
import { fontHref } from "@/lib/google-fonts";
import { MENU_COOKIE, menuState } from "@/lib/menu";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ brand: string }> }) {
  const { brand } = await params;
  const kit = validId(brand) ? await getKit(brand) : null;
  return { title: { default: kit?.name ?? "Brand", template: `%s · ${kit?.name ?? "Brand"}` } };
}

/** Everything under /b/<brand>: loads the kit, its fonts and media, and makes it the studio's subject. */
export default async function BrandLayout({ children, params }: { children: React.ReactNode; params: Promise<{ brand: string }> }) {
  const { brand: id } = await params;
  const kit = validId(id) ? await loadKit(id) : null;
  if (!kit) notFound();
  const [media, jar] = await Promise.all([listMedia(id), cookies()]);
  const theme = themeFromKit(kit);
  const handle = kit.handles.find((h) => h.startsWith("@")) ?? (kit.handles[0] ? `@${kit.handles[0].split("/").filter(Boolean).pop()}` : `@${kit.id}`);
  const reviewClaims = syncClaimsWithKit(kit, kit.claims);
  const summary: BrandSummary = {
    id: kit.id,
    name: kit.name,
    handle,
    site: kit.sources.website?.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") ?? "",
    status: kit.status,
    claimsToReview: new Set(reviewClaims.filter((c) => c.status === "proposed").map((c) => `${c.kind}|${c.text.trim()}`)).size,
    theme,
    locked: lockedBrand() === kit.id,
  };
  const families = [...new Set([theme.fonts.display, theme.fonts.body])];
  const fontVars = {
    "--font-display-face": `"${theme.fonts.display}", var(--font-ui), sans-serif`,
    "--font-body-face": `"${theme.fonts.body}", var(--font-ui), sans-serif`,
  } as React.CSSProperties;

  return (
    <div data-studio-fonts style={fontVars}>
      {/* React hoists these into <head> and waits for them, so canvases draw in the brand fonts. */}
      {families.map((f) => (
        <link key={f} rel="stylesheet" href={fontHref(f)} precedence="default" />
      ))}
      <BrandProvider brand={summary} initialMedia={media}>
        <StudioShell initial={{ editor: menuState(jar.get(MENU_COOKIE.editor)?.value), other: menuState(jar.get(MENU_COOKIE.other)?.value) }}>{children}</StudioShell>
      </BrandProvider>
    </div>
  );
}
