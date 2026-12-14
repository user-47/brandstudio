# Trends bank

Recipes to invoke or remix. Each one is written so it can be built with this codebase's primitives.
**Tags:** `evergreen` (holds up for years) or `trend` (date-sensitive; re-check after ~6 months).
**Status:** `built` (a variant exists, named in the entry), `idea` (not built yet).
The brand always wins: skip a recipe whose "Avoid for" list includes the brand's style.

Recipe format: name · date · tag · status · best for / avoid for · grid · type (k units) ·
colour roles · primitives · risks.

---

## Findings behind this bank (2026-12-11)

- The hook slide decides most of a carousel's reach: the largest type, high contrast, a continuation cue.
  Slide 2 is re-served as an entry point, so it must stand alone.
- One idea per slide, one type and colour system, 6–10 slides.
- Editorial layouts (serif, oversized type, everyday photos, unexpected crops), collage or vision-board
  slides, list hooks ("things that deserve a red card"), and "Plan A / B / C" are trending on
  Instagram (mid-to-late 2026).
- LinkedIn document carousels: clarity over complexity, big text, bold simple data visuals.
- Thumbnails: few words, never the title repeated, no text bottom-right on YouTube, top-anchored text
  with the hero below, or half-and-half splits; readable at 100px wide.
- Broader design: bento grids are the most adopted layout trend; expressive type is replacing
  stock imagery as the main attraction.
- Sources: see the end of this file. Most are vendor blogs: treat their statistics as rough.

---

## Carousel content slides

### Big number tip
2026-12-11 · evergreen · built (text `number`)
- **Best for:** all styles. **Avoid for:** none.
- **Grid:** the numeral at the top-left of the band (or centred if `align: center`), then the heading, then the body.
- **Type:** numeral = poster face, up to 320k (about 5× the heading), tight; heading 64k; body 34k.
- **Colour:** numeral fill = `headFill()` (accent on bold and playful, gloss on glass); text = `ink`.
- **Primitives:** `poster`, `heading`, `headFill`, `divider`, `bullet`.
- **Risks:** a 2-digit numeral on square format eats height; `fit` the numeral too. Derive it from the
  label ("Tip 03" → "03") so the words never get lost.

### Pull quote
2026-12-11 · evergreen · built (text `quote`)
- **Best for:** editorial, minimal, glass. **Avoid for:** none, but bold needs caps to work.
- **Grid:** a giant opening quote mark top-left (decorative, the accent role), the quote as large heading
  type, then an attribution label below.
- **Type:** quote 56–68k at heading weight, leading 1.12; the mark is 260k in the display face.
- **Colour:** the mark is `decoOn` (shape only, never text).
- **Primitives:** `heading`, `quoteMark` (one per style: gloss, hairline accent, accent block, `//` comment for tech, outlined for playful), `divider`, the body as attribution.
- **Risks:** a long quote → warn at more than 4 lines; the body becomes the attribution.

### Stat
2026-12-11 · trend (data slides, LinkedIn-style) · built (text `stat`)
- **Best for:** tech, bold, minimal. **Avoid for:** none.
- **Grid:** the label, a huge figure (the heading text) filling the width, a divider, a one-line explanation (the body).
- **Type:** the figure is poster face, fit to the full width, max 380k, 1 line; the body is 34k.
- **Primitives:** `poster`, `headFill`, `divider`.
- **Risks:** the figure must be short (≤ 6 characters reads best); warn above 8.

### Split photo
2026-12-11 · evergreen · built (text `split`)
- **Best for:** all styles with photos. **Avoid for:** brands without a photo library (falls back to an empty slot plus a warning).
- **Grid:** the photo fills the top ~45% edge to edge (on square, the left 45%); the text block sits in the rest.
- **Primitives:** `cover` (full-bleed, not `photoFrame`), `backdrop(..., { decor: false })` then `decorate` over the photo, `seam` where the photo meets the colour, `labelBlock`, `heading`, `divider`.
- **Risks:** the text area is small; heading max 3 lines at 56k.

### Checklist
2026-12-11 · evergreen · built (text `checklist`)
- **Best for:** all; strong for tech (ticks) and playful. **Avoid for:** none.
- **Grid:** the heading, then each body line as a `card` row with a `badge` number on the left.
- **Type:** rows at 32k, single line preferred (2 max).
- **Primitives:** `card`, `badge`, `heading`.
- **Risks:** more than 5 rows overflows the post; warn and suggest splitting.

### Plan A / B / C
2026-12-11 · trend · built (text `plans`)
- **Best for:** all styles. **Avoid for:** none.
- **Grid:** label, the question as the heading, then 2–4 option rows; each row is a big poster-face letter
  (A/B/C) and the option text; the last row is the pick.
- **Type:** letters 56k poster; option text 32k, max 2 lines; heading 60k.
- **Colour:** the pick uses `highlightCard` (accentMid fill, `dark` text; gloss in glass); other rows use `card`.
- **Primitives:** `card`, `highlightCard`, `poster`, `headFill`, `heading`, `labelBlock`.
- **Risks:** "Plan B:" prefixes are stripped and the first letter capitalised; more than 4 lines warns.

### Red card list ("things that deserve a red card")
2026-12-11 · trend · idea
- A list hook where each value slide shows a "card" (a rotated rectangle, style-dependent) with the
  offending item. Great for playful and bold; avoid for editorial and glass.

### Collage or vision board
2026-12-11 · trend · idea
- 3–5 overlapping photo frames (slight rotations in playful, a strict grid in tech and minimal), with a label
  on top. Needs multi-photo slots in the data model.

### Bento grid
2026-12-11 · trend · idea
- A 6-column grid of 3–5 tiles: one large photo tile, one number tile, one quote tile, one label tile.
  Best as a summary slide (slide N-1). Tiles via `card`; tile text needs its own contrast check.

## Covers and thumbnails

### Type-led cover
2026-12-11 · trend (expressive type over stock imagery) · built (thumbnail `type`)
- **Best for:** bold, editorial, minimal, tech; brands with few photos. **Avoid for:** none.
- **Grid:** a solid brand background (`backdrop` dark, or page for the light panel), a giant title filling
  ~70% of the width, top-left aligned, the label above, the subtitle below; the photo is optional as a small
  framed inset at the bottom right (not under the YouTube badge).
- **Type:** the title is poster face, max 150k (post) and 120k (YouTube), up to 4 lines.
- **Primitives:** `backdrop`, `poster`, `headFill`, `drawLabel`, `divider`, `photoFrame`.
- **Risks:** a very long title; `fit` down and warn.

### Framed cover
2026-12-11 · evergreen · built (thumbnail `framed`)
- **Best for:** editorial, glass, minimal, playful. **Avoid for:** none.
- **Grid:** portrait: the text is measured first and the frame takes the room left above it (≤ 60% of the band,
  warning under 30%), below any top-corner logo. Landscape: the photo framed on the right 50% (starting below a
  top-right logo), the text on the left.
- **Type:** title up to 88k (76k when the title is in caps, since caps run wide), 3 lines.
- **Lesson (2026-12-11):** a fixed frame height pushed a 3-line caps title's subtitle off the canvas. Measure the text first.
- **Primitives:** `backdrop`, `photoFrame`, `drawLabel`, `poster`, `divider`.

### Top text, bottom hero (YouTube)
2026-12-11 · trend · idea
- The text anchored to the top 40% over a top-down scrim, the subject below. Remix of `bottom` with
  the position set to top; mostly reachable today via `textLayout.position = "top"` on `left`.

### Before / after split
2026-12-11 · evergreen · idea
- Two photos side by side (or stacked on story) with BEFORE / AFTER labels via `drawLabel`; reuses
  the this-or-that tile code.

---

## Sources

- Instagram carousel trends, fall 2026: https://mysocialboutique.co/5-instagram-carousel-design-trends-fall-2026/
- Instagram carousel trends 2026: https://www.whaaat.ai/blog/instagram-carousel-trends-2026-12-formats-blowing-up-right-now
- Carousel best practices 2026: https://www.adpicto.com/en/blog/instagram-carousel-best-practices-2026
- Slide-by-slide guide: https://editingkaro.com/blog/instagram-carousel-design-guide
- Sizes and formats: https://postprism.app/blog/instagram-carousel-best-practices
- YouTube thumbnail design: https://1of10.com/blog/youtube-thumbnail-design/
- YouTube thumbnail trends 2026: https://thumby.app/en/blog/youtube-thumbnail-trends-2026
- Thumbnail best practices 2026: https://www.longwave.media/blog/youtube-thumbnail-best-practices-2026
- LinkedIn carousel best practices 2026: https://www.oktopost.com/blog/linkedin-carousel-pdf-best-practices/
- LinkedIn PDF carousel guide 2026: https://www.trymypost.com/blog/linkedin-pdf-carousel-design-guide-2026
- Bento and UI trends 2026: https://writerdock.in/blog/bento-grids-and-beyond-7-ui-trends-dominating-web-design-2026
- Graphic design trends 2026: https://www.stymix.com/blog/top-graphic-design-trends
