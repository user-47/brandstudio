import { resolveGoogleFont } from "@/lib/google-fonts";

/** Redirects to a working Google Fonts stylesheet for ?family=, so pages can link one URL per font. */
export async function GET(req: Request) {
  const family = new URL(req.url).searchParams.get("family") ?? "";
  const url = await resolveGoogleFont(family);
  if (!url) return new Response("Font not found on Google Fonts", { status: 404 });
  return new Response(null, { status: 302, headers: { location: url, "cache-control": "private, max-age=86400" } });
}
