# Learnings

The creative director's memory. Read first on every design task. Updated by `/design-reflect`.
Keep it short: at most 50 rules under Confirmed Preferences. Merge duplicates; delete rules that
no longer apply. Every rule is binary (you can tell whether a design breaks it) and has a date and a reason.

## Confirmed Preferences

1. **Every brand must look distinct; never a reskin of TNC.** (2026-12-10) Why: the user's first
   complaint was that all brands looked like thenovembercouple.com.
2. **Glass is TNC's look and stays pixel-identical.** Any shared change must leave glass renders
   unchanged unless the change is deliberately to glass. (2026-12-10) Why: TNC is brand #1 and its look is approved.
3. **No glass, gloss, frosted panels or radial glows outside the glass style.** (2026-12-10) Why:
   those motifs are what made other brands read as TNC.
4. **Text sits only on dark, page, a shaded photo, or accentMid with dark text.** Accent and secondary
   are for shapes only. (2026-12-10) Why: WCAG AA on every brand palette, verified by `checkContrast`.
5. **Show, don't claim: verify designs with gallery screenshots before calling them done.**
   (2026-12-10) Why: the first render check caught three contrast failures that code review missed.
6. **Variety comes from layout variants with deliberate rhythm, not random decoration.**
   (2026-12-11) Why: the user asked for more creative variety in carousels and thumbnails, and the
   structure itself was approved.

## Usage log

One line per design task: `date · format · kind/variant · styles checked · outcome (approved / tweaked / reverted)`.
`/design-reflect` counts these per format to decide when to offer a trend refresh (every 3 uses).

| Date | Format | Kind / variant | Styles | Outcome |
|---|---|---|---|---|
| 2026-12-10 | all | design styles (6) | all | approved |
| 2026-12-11 | carousel | text: number, quote, stat, split, checklist | all | pending review |
| 2026-12-11 | thumbnail | covers: type, framed | all | pending review |
| 2026-12-11 | carousel | text: plans (Plan A/B/C); Shuffle; engine picks layouts | all | pending review |

## Trend refreshes

| Date | Format | Recipes added |
|---|---|---|
| 2026-12-11 | carousel, thumbnail, cards | initial bank (see trends-bank.md) |
