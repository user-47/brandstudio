# Carousels

Code: `lib/studio/templates/carousel.ts` (slides, presets, `renderSlide`, slide numbers),
`slides.ts` (text, photo, end), `thumbnail.ts` (cover), `question.ts`, `giveaway.ts`.
Formats: `post` 1080×1350 (4:5, the default) and `square` 1080×1080. Max 20 slides.

## Pacing: the shape of a good carousel

| Slot | Job | Typical kind / variant |
|---|---|---|
| 1. Hook | Earn the swipe. The largest type, the highest contrast, a reason to continue. | cover (photo or type-led) |
| 2. Re-hook | Instagram often re-serves a carousel starting at slide 2, so it must stand alone and restate the promise. | text `number` or `stat` |
| 3 to N-1. Value | One idea per slide. Repeat a structure so it reads as a set; vary density. | text variants, question, photo |
| N. Close | One action: save, share, follow, comment. | end |

- 6–10 slides is the sweet spot for saves. Under 4 feels thin; over 12 needs a strong reason.
- **Rhythm, not randomness.** Pick 2–3 layouts for the value slides and alternate them, e.g.
  number → checklist → number → quote → number. The same layout five times in a row is the
  biggest "template" tell.
- Change density every 2–3 slides: a dense checklist after two airy number slides.
- Photo slides are breathers; put one every 3–4 text slides when the brand has photos.

## The hook slide (slide 1)

- Title 2–6 words, set as poster type. Use the subtitle for the specific payoff ("in 7 days",
  "what we spent").
- A **continuation cue**: the swipe pill (`pager` draws it per style), a cropped element running
  off the right edge, or a numbered promise ("5 habits").
- No logo-only covers and no "Introduction". The logo may sit small in a corner.
- Hook word patterns that test well: a number, "mistake", "nobody tells you", "before you",
  "the real cost of", "X vs Y". The idea engine writes the words; the layout must give them room.

## Continuity across slides

- One background default for the carousel (`CarouselDraft.theme`); individual slides override it
  sparingly (`ownTheme`). Switching dark ↔ light on every slide is noise; once to mark a section is
  rhythm.
- Same margins, same label position, same slide-number treatment on every slide.
- A numbered series (Tip 01…05) should keep the numeral in the same place on each slide.
- The handle appears on question slides' footer and the end slide; don't add it everywhere.

## Safe zones

- Text stays in `safeBand(carouselFormat(c))`: top `0.075 × min(W, H)`, bottom the same plus the
  56k strip reserved for slide numbers when numbers or swipe are on.
- **Grid crop:** Instagram's profile grid now crops to 3:4 (1080×1440 shown as 3:4 of a 4:5 post,
  trimming about 45px top and bottom). Keep the focal text away from the outer ~60k top and bottom
  on covers.
- Instagram added a 3:4 (1080×1440) upload format in 2026. If it's added to `FORMATS`, every
  variant must handle the taller canvas through `safeBand`, never hard-coded heights.

## Slide-number treatment

Drawn by `pager()` in `style.ts`, one treatment per style (glass pill, editorial folio
"02 / 09", minimal "2/9", bold block, tech progress segments, playful dots). Variants must leave
the bottom strip free; never draw text below `band.bottom`.

## Variant checklist (text slide and others)

- [ ] Works with and without a photo (`inset` or `photo` theme), with an empty label, with a
      1-line and a 3-line heading, and with 0 and 5 bullets.
- [ ] Honours `textLayout` position, align, size, font and chip size; `logo` show, place and size.
- [ ] `changeKind` round-trip keeps the words; a missing `variant` renders `standard`.
- [ ] All six styles in the gallery, two brands, zero contrast issues.
