import { z } from "zod";
import { AiError, provider } from "@/lib/ai";
import { slugify } from "@/lib/brand/kit";
import { deleteBrand, ensureBrandDir, freeId, listBrands, saveKit, saveSources } from "@/lib/brand/store";
import { draftToKit, extractKit } from "@/lib/extract/brand";
import { ingest } from "@/lib/ingest";
import { parseRepoUrl } from "@/lib/ingest/github";
import { normalizeSite } from "@/lib/ingest/website";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 600;

export async function GET() {
  return Response.json({ brands: await listBrands() });
}

const Body = z
  .object({
    website: z.string().trim().max(300).optional(),
    repo: z.string().trim().max(300).optional(),
    githubToken: z.string().trim().max(300).optional(),
    captions: z.string().max(40_000).optional(),
    notes: z.string().max(8_000).optional(),
  })
  .refine((b) => b.website || b.repo, { message: "Add the website, the repo, or both." });

/**
 * Creates a brand from its website and/or repo. Streams newline-delimited JSON so the page can
 * show each step:  {"type":"step","label":"…"} … {"type":"done","id":"acme"}  or  {"type":"error","message":"…"}
 */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  const input = parsed.data;
  try {
    if (input.website) normalizeSite(input.website);
    if (input.repo) parseRepoUrl(input.repo);
  } catch (err) {
    return Response.json({ error: err instanceof TypeError ? "That website address doesn't look right." : (err as Error).message }, { status: 400 });
  }
  if (!provider()) return Response.json({ error: "Add ANTHROPIC_API_KEY (or OPENROUTER_API_KEY) to .env.local first." }, { status: 503 });

  const base = slugify(input.website ? normalizeSite(input.website).hostname.replace(/^www\./, "").split(".")[0] : parseRepoUrl(input.repo!).repo);
  const id = await freeId(base);

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (o: object) => controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      let last = 0;
      try {
        await ensureBrandDir(id);
        const bundle = await ingest(id, input, (label) => send({ type: "step", label }));
        for (const w of bundle.warnings) send({ type: "warning", label: w });
        await saveSources(id, bundle);
        send({ type: "step", label: `Writing the brand kit from ${bundle.website?.pages.length ?? 0} pages and ${bundle.repo?.files.length ?? 0} repo files (1–3 minutes)` });
        const draft = await extractKit(bundle, {
          signal: req.signal,
          onProgress: (chars) => {
            if (chars - last >= 400) {
              last = chars;
              send({ type: "progress", chars });
            }
          },
        });
        await saveKit(draftToKit(id, draft, input, bundle), undefined, { requireExistingDir: true });
        send({ type: "done", id });
      } catch (err) {
        if (!(err instanceof AiError)) console.error("[brands]", err);
        await deleteBrand(id).catch(() => {});
        send({ type: "error", message: (err as Error).message || "Something went wrong. Try again." });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}
