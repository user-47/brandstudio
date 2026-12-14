export type KitStatus = "draft" | "approved";

/**
 * Export gate for the studio: a kit must be approved, and the current render must have no
 * overflow/contrast warnings. Returns human-readable reasons in display order.
 */
export function exportBlockers(status: KitStatus, warnings: readonly string[], claimsToReview = 0): string[] {
  const out: string[] = [];
  if (status !== "approved") out.push("This kit is still a draft. Review and approve it before exporting.");
  if (claimsToReview > 0) out.push(`${claimsToReview} claim${claimsToReview === 1 ? " needs" : "s need"} review before exporting.`);
  out.push(...warnings);
  return out;
}
