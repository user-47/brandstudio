# Principles: hierarchy, type, space, colour, taste

Distilled from research into well-regarded design skills (Impeccable, Taste, baoyu-article-illustrator;
see Sources) and general editorial practice, translated into this codebase's canvas terms.
All sizes are in `k` units (`k = W / 1080`, so 1k = 1px on a 1080-wide post).

## Hierarchy

- **Three levels, maximum, per slide:** the focal element (headline, number, photo), the support
  (body, subtitle, options) and the furniture (label, handle, slide number, logo).
- **Size contrast does the work.** Each level should be clearly bigger than the next. Aim for
  ≥ 2× between the focal element and the support, and ≥ 1.5× between support and furniture.
  The text slide's 72k heading to 34k body is about right; a 48k heading over 34k body is mush.
- **One focal point.** If the photo is the focal point, the type steps back (smaller, at the edge).
  If the type is the focal point, the photo becomes a crop, a frame or texture.
- **Reading order** should be obvious with the image blurred: squint at the gallery screenshot.
- Furniture is quiet: labels at ~20k, handle ~26k, slide numbers ~22k. Never make it louder by
  making it bigger; style.ts decides its colour treatment.

## Type

- **Two typefaces maximum:** the kit's display and body fonts (`a.display`, `a.sans`). The font sets
  in `lib/studio/fonts.ts` swap the display face only.
- **Poster type** (covers, end slides, giveaway headline): `poster(a)`, tight leading (0.92–1.0),
  short lines (2–5 words). Caps follow the style (glass and bold always; others follow the kit).
- **Heading type** (text slides, questions): `heading(a)`, leading 1.05–1.12, ≤ 3 lines.
- **Body:** `a.sans` at 400, 30–36k, leading 1.35–1.45, line length ≤ ~40 characters on a post.
- **Numerals as display:** a big number (tip 03, 72%, $40) is a legitimate focal element. Set it
  in the display face, 1.5–3× the headline size.
- **Tracking:** caps get positive tracking (0.08–0.2em) at small sizes; big display type gets
  negative tracking (-0.01 to -0.035em). Never track lowercase body.
- **Fit, don't overflow:** `fit()` steps the size down to a floor; when it hits the floor, push a
  warning asking the user to shorten. Never silently clip.

## Space and grid

- **Margins:** 84k sides on posts (96k for centred end slides); thumbnails 64k. The safe band
  (`safeBand(f)`) is the vertical limit; story formats keep 260k top / 360k bottom free for UI.
- **Spacing scale:** stack gaps from {18, 22, 30, 40, 44}k. Related things are closer than
  unrelated things (label to heading < heading to body).
- **Alignment:** left-aligned by default; centre only short, symmetric content (end slides,
  single-line covers). Everything on a slide shares one left edge unless the variant is
  deliberately asymmetric.
- **Grids that work at 1080 wide:** 2 columns (456k each, 24k gutter) for comparisons; a 6-column
  grid (≈ 140k modules) for bento layouts; a 12-row baseline for editorial covers.
- **Cut before you shrink.** If it doesn't fit at the designed size, the content is too long.

## Colour

- Colour roles only (`COLORS`). Contrast is engineered in `buildColors()`; the live check
  (`checkContrast`) proves it per render.
- **60/30/10:** the background role (dark or page) is ~60%, photo or support ~30%, accent ≤ 10%.
  Accent is for one thing per slide: the CTA, the number, the rule, or the label, not all four.
- Photos under text always get the style's shading (`backdrop()` on photo themes, or a gradient
  scrim sized to the text). Contrast is measured, not assumed.

## Composition moves that create variety (without breaking the brand)

- **Scale shift:** one element dramatically bigger than expected (a numeral, a word, a crop).
- **Crop:** let a photo or a giant letter run off the edge. It implies continuation (good for hooks).
- **Asymmetry:** text in the lower-left third with the upper two-thirds left to the photo or empty.
- **Repetition with change:** the same structure across slides 2–N with one element changing
  (the numeral, the photo), which gives rhythm, not monotony.
- **Frame:** a photo inset (via `photoFrame`) instead of full-bleed changes the pace.
- **Density change:** alternate one dense slide (checklist) with one airy slide (quote).

## Anti-slop list

Generic, machine-made tells to avoid:
- Everything centred, every slide the same layout, every element the same size.
- Decorative gradients or glows that don't belong to the brand's style.
- Pure black and pure grey where the brand has a tinted dark or neutral (use the roles).
- Grey text on a coloured block; light text on a mid-tone photo without shading.
- Cards inside cards; borders and shadows on everything.
- Stock "inspirational" filler copy in templates' defaults (defaults should be useful examples).
- Emoji as decoration in display type.
- A literal metaphor where the idea itself could be shown (show the number, the list, the
  before/after, not a lightbulb).

## Self-critique checklist (run on every gallery screenshot)

1. What do I see first? Is that the point of the slide?
2. Could any element be removed without loss? Remove it.
3. Is there a clear size jump between levels?
4. Does each of the six styles still look like itself, not like glass?
5. Is any text within ~40k of an edge, a decoration, or a UI overlay zone?
6. At 130px wide (profile grid) or 168px (YouTube on a phone), can I still read the focal text?

## Sources

- Impeccable (Paul Bakaus, Apache-2.0): https://cdn.jsdelivr.net/npm/impeccable@2.3.2/README.repo.md
- Taste Skill (Leonxlnx, MIT): https://raw.githubusercontent.com/leonxlnx/taste-skill/main/README.md
- baoyu-article-illustrator (JimLiu): https://raw.githubusercontent.com/jimliu/baoyu-skills/HEAD/skills/baoyu-article-illustrator/SKILL.md
