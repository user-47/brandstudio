import "server-only";
import { ask } from "@/lib/ai";
import type { BrandKit } from "@/lib/brand/kit";
import { listInspiration } from "@/lib/brand/store";
import { favouriteLayouts } from "@/lib/studio/reference";
import { FORMAT_IDS, requestSchema, type ContentPack, type FormatId } from "./schema";
import { ideaMessage, systemPrompt } from "./prompt";
import { validatePack, type QaIssue } from "./validate";

export type IdeaInput = { idea: string; notes?: string; formats?: readonly FormatId[] };

export interface GeneratedPack {
  pack: ContentPack;
  /** Deterministic preflight. Errors mean the pack does not fit the studio's hard limits. */
  qa: QaIssue[];
}

/** Turns one idea into a content pack in the brand's voice. Server-only. */
export async function generatePack(kit: BrandKit, input: IdeaInput, opts: { onProgress?: (chars: number) => void; signal?: AbortSignal } = {}): Promise<GeneratedPack> {
  const formats = input.formats?.length ? FORMAT_IDS.filter((f) => input.formats!.includes(f)) : FORMAT_IDS;
  const schema = requestSchema(formats, kit.pillars.map((p) => p.slug));
  // Designs the brand saved to its inspiration board steer which layouts the carousel leans on.
  const liked = favouriteLayouts(await listInspiration(kit.id));
  const pack = (await ask({ schema, system: systemPrompt(kit, liked), user: ideaMessage(input.idea, input.notes, formats), effort: "high", title: `Brand Studio: ${kit.name}`, ...opts })) as ContentPack;
  return { pack, qa: validatePack(pack) };
}
