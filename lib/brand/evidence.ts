import { normalizeColor } from "@/lib/color";
import type { SourceBundle } from "@/lib/ingest/types";
import type { BrandClaim, BrandEvidence, BrandKit, KitDraft, SourceRef } from "./kit";

/**
 * Deterministic evidence checks for extracted kits. The model proposes; code verifies what it
 * can against the source corpus. Nothing here marks a claim approved — that stays a human act.
 */

type Corpus = {
  kind: SourceRef["kind"];
  label: string;
  url?: string;
  path?: string;
  text: string;
};

const clean = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/** Whole-phrase match: a short claim like "art" must not match inside "started", "café", "कि" or "art_work". */
function containsPhrase(haystack: string, needle: string): boolean {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const word = String.raw`[\p{L}\p{N}\p{M}\p{Pc}]`;
  const startsNumber = /^\p{N}/u.test(needle);
  const endsNumber = /\p{N}$/u.test(needle);
  const left = `(?<!${word})${startsNumber ? String.raw`(?<![\p{N}][.,:/-])` : ""}`;
  const right = `(?!${word})${endsNumber ? String.raw`(?![.,:/-][\p{N}])` : ""}`;
  return new RegExp(`${left}${escaped}${right}`, "u").test(haystack);
}

/** Finds an exact, case/whitespace-insensitive copy of `text` in the source corpus. */
export function findSupport(text: string, bundle: SourceBundle): SourceRef[] {
  const needle = clean(text);
  if (!needle) return [];
  const refs: SourceRef[] = [];
  for (const c of corpus(bundle)) {
    if (!containsPhrase(clean(c.text), needle)) continue;
    refs.push({
      kind: c.kind,
      label: c.label,
      url: c.url,
      path: c.path,
      quote: text.length <= 300 ? text : undefined,
    });
  }
  return dedupe(refs);
}

function corpus(bundle: SourceBundle): Corpus[] {
  const out: Corpus[] = [];
  for (const p of bundle.website?.pages ?? []) {
    out.push({
      kind: "website",
      label: p.title || p.url,
      url: p.url,
      text: [p.title, p.description, ...p.headings, p.text].filter(Boolean).join("\n"),
    });
  }
  for (const f of bundle.repo?.files ?? []) {
    out.push({ kind: "repo", label: f.path, path: f.path, url: bundle.repo?.url, text: f.content });
  }
  if (bundle.captions?.trim()) out.push({ kind: "captions", label: "Supplied captions", text: bundle.captions });
  if (bundle.notes?.trim()) out.push({ kind: "notes", label: "Brand notes", text: bundle.notes });
  return out;
}

const keyOf = (s: SourceRef) => JSON.stringify([s.kind, s.url ?? "", s.path ?? "", s.quote ?? ""]);
const dedupe = (refs: SourceRef[]) => [...new Map(refs.map((r) => [keyOf(r), r])).values()];

/** The fields whose extraction-time evidence becomes stale when a person edits them. */
export function evidenceInputs(kit: BrandKit): string {
  return JSON.stringify({
    oneLiner: kit.identity.oneLiner,
    whatTheyDo: kit.identity.whatTheyDo,
    offerings: kit.identity.offerings,
    proofPoints: kit.identity.proofPoints,
    compliance: kit.rules.compliance,
    palette: kit.visual.palette,
    sampleLines: kit.voice.sampleLines,
  });
}

/** Marks extraction checks for re-review after the fields they describe change. */
export function markEvidenceStale(evidence: BrandEvidence[], changed: boolean): BrandEvidence[] {
  if (!changed) return evidence;
  return evidence.map((entry) => {
    if (entry.status !== "verified") return entry;
    const note = entry.note ? `${entry.note} ` : "";
    return { ...entry, status: "needs_review", note: `${note}The kit changed after extraction; re-check this.` };
  });
}

/** Applies the client-editable part of evidence review; field, note and sources stay server-derived. */
export function applyEvidenceReview(current: BrandEvidence[], raw: unknown): BrandEvidence[] {
  const updates = new Map<string, BrandEvidence["status"]>();
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const { id, status } = item as { id?: unknown; status?: unknown };
      if (typeof id === "string" && (status === "verified" || status === "needs_review")) updates.set(id, status);
    }
  }
  return current.map((entry) => {
    const status = updates.get(entry.id);
    return status ? { ...entry, status } : entry;
  });
}

/** True when a normalized hex was present in the extracted colour candidates. */
export function isCandidateColor(hex: string, bundle: SourceBundle): boolean {
  const normalized = normalizeColor(hex);
  if (!normalized) return false;
  return bundle.colors.some((c) => normalizeColor(c.hex) === normalized);
}

/** Checks the model's verbatim sample lines and records what was dropped. */
export function verifySampleLines(lines: string[], bundle: SourceBundle) {
  const kept: string[] = [];
  const evidence: BrandEvidence[] = [];
  const notes: KitDraft["notes"] = [];
  lines.forEach((line, i) => {
    const sources = findSupport(line, bundle);
    if (sources.length) {
      const index = kept.length;
      kept.push(line);
      evidence.push({
        id: `sample-${index + 1}`,
        field: `voice.sampleLines[${index}]`,
        status: "verified",
        note: "Verbatim line found in the source material.",
        sources,
      });
    } else {
      evidence.push({
        id: `sample-dropped-${i + 1}`,
        field: "voice.sampleLines",
        status: "needs_review",
        note: "The line was not found verbatim in the sources, so it was removed. Add a real caption or quote if it matters.",
        sources: [],
      });
      notes.push({
        field: "voice.sampleLines",
        confidence: "low",
        note: `Removed a sample line that was not found verbatim in the sources: “${line.slice(0, 120)}${line.length > 120 ? "…" : "”"}`,
      });
    }
  });
  return { lines: kept, evidence, notes };
}

/** Builds the app-side claim registry and extraction audit trail for a finished draft. */
export function buildEvidence(draft: KitDraft, bundle: SourceBundle): { claims: BrandClaim[]; evidence: BrandEvidence[] } {
  const claims: BrandClaim[] = [];
  const evidence: BrandEvidence[] = [];
  const seenClaims = new Set<string>();

  const addClaim = (kind: BrandClaim["kind"], text: string, extra: SourceRef[] = []) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const key = `${kind}|${trimmed}`;
    if (seenClaims.has(key)) return;
    seenClaims.add(key);
    const support = findSupport(trimmed, bundle);
    const sources = dedupe([...extra, ...support]);
    claims.push({
      id: `claim-${kind}-${claims.length + 1}`,
      kind,
      text: trimmed,
      sources,
      supported: support.length > 0,
      status: "proposed",
    });
  };

  addClaim("fact", draft.identity.oneLiner);
  addClaim("fact", draft.identity.whatTheyDo);
  for (const o of draft.identity.offerings) {
    addClaim("offering", `${o.name}: ${o.description}`, o.url ? [{ kind: "website", url: o.url, label: "Offering page" }] : []);
  }
  for (const p of draft.identity.proofPoints) addClaim("proof", p);
  for (const c of draft.rules.compliance) addClaim("compliance", c);

  for (const [i, color] of draft.visual.palette.entries()) {
    const ok = isCandidateColor(color.hex, bundle);
    evidence.push({
      id: `palette-${i + 1}`,
      field: `visual.palette[${i}]`,
      status: ok ? "verified" : "needs_review",
      note: ok ? "Colour came from the extracted candidates." : "Colour was not in the extracted candidates; check it before approving.",
      sources: ok ? [{ kind: "website", label: "Extracted colour candidates", quote: color.evidence }] : [],
    });
  }
  return { claims, evidence };
}
