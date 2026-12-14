import { offeringText, type BrandClaim, type BrandKit } from "./kit";

const STATUSES = new Set<BrandClaim["status"]>(["proposed", "approved", "rejected"]);

const STATUS_RANK: Record<BrandClaim["status"], number> = { rejected: 0, proposed: 1, approved: 2 };

/** When duplicate claim rows exist, keep the strongest review state (approved > proposed > rejected). */
export function preferredStatus(a: BrandClaim["status"], b: BrandClaim["status"]): BrandClaim["status"] {
  return STATUS_RANK[a] >= STATUS_RANK[b] ? a : b;
}

/**
 * Applies the only client-editable part of the claim registry: review status. Text, sources,
 * support and provenance stay server-derived so an API caller cannot forge an audit trail.
 * Unknown ids are ignored; claims cannot be created or deleted through the kit editor.
 */
export function applyClaimReview(current: BrandClaim[], raw: unknown): BrandClaim[] {
  const updates = new Map<string, BrandClaim["status"]>();
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const { id, status } = item as { id?: unknown; status?: unknown };
      if (typeof id === "string" && typeof status === "string" && STATUSES.has(status as BrandClaim["status"])) {
        updates.set(id, status as BrandClaim["status"]);
      }
    }
  }
  return current.map((claim) => {
    const status = updates.get(claim.id);
    return status ? { ...claim, status } : claim;
  });
}

const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return (h >>> 0).toString(36);
};

const claimKey = (kind: BrandClaim["kind"], text: string) => `${kind}|${text.trim()}`;

/** The claim-backed fields in a kit, in the same wording renderBible uses. */
function claimTexts(kit: BrandClaimSource): { kind: BrandClaim["kind"]; text: string }[] {
  const out: { kind: BrandClaim["kind"]; text: string }[] = [];
  const seen = new Set<string>();
  const add = (kind: BrandClaim["kind"], text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const key = claimKey(kind, trimmed);
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ kind, text: trimmed });
  };
  add("fact", kit.identity.oneLiner);
  add("fact", kit.identity.whatTheyDo);
  for (const o of kit.identity.offerings) add("offering", offeringText(o));
  for (const p of kit.identity.proofPoints) add("proof", p);
  for (const c of kit.rules.compliance) add("compliance", c);
  return out;
}

type BrandClaimSource = Pick<BrandKit, "identity" | "rules">;

/**
 * Reconciles the claim registry after a kit edit. Existing claims keep their review state and
 * provenance; new or changed text becomes a new proposed claim; claims whose text is no longer
 * in the kit are retired (rejected) so they cannot be silently reused.
 */
export function syncClaimsWithKit(kit: BrandClaimSource, claims: BrandClaim[]): BrandClaim[] {
  const existing = new Map<string, BrandClaim>();
  for (const claim of claims) {
    const key = claimKey(claim.kind, claim.text);
    const previous = existing.get(key);
    if (!previous) {
      existing.set(key, claim);
      continue;
    }
    existing.set(key, {
      ...previous,
      status: preferredStatus(previous.status, claim.status),
      supported: previous.supported || claim.supported,
      sources: previous.sources.length ? previous.sources : claim.sources,
    });
  }
  const seen = new Set<string>();
  const next: BrandClaim[] = [];
  for (const { kind, text } of claimTexts(kit)) {
    const key = claimKey(kind, text);
    seen.add(key);
    const found = existing.get(key);
    if (found) {
      next.push(found);
      continue;
    }
    next.push({
      id: `manual-${kind}-${hash(text)}`,
      kind,
      text,
      sources: [],
      supported: false,
      status: "proposed",
    });
  }
  for (const claim of existing.values()) {
    if (seen.has(claimKey(claim.kind, claim.text))) continue;
    next.push(claim.status === "rejected" ? claim : { ...claim, status: "rejected" });
  }
  return next;
}
