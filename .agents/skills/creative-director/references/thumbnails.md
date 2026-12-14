# Thumbnails and covers

Code: `lib/studio/templates/thumbnail.ts` (`renderThumbnail`, layouts `left` | `bottom` | `split`,
`panel` dark/light, `shade`, `emblem`, `accent`). Also used as the carousel cover.
Formats (`lib/studio/formats.ts`): `youtube` 1280×720, `post` 1080×1350, `story` 1080×1920,
`pin` 1000×1500, `square` 1080×1080. Thumbnails scale by `k0 = min(W, H) / 720`.

## What a thumbnail must do

It is read at postage-stamp size: 168px wide on a phone's YouTube feed, 110–150px in grids.
The `FEED_SIZE` preview in the studio shows that size; design for it.

- **Few words:** 2–5, ideally under ~20 characters per line, max 2–3 lines on YouTube.
- **Don't repeat the video title.** The thumbnail text is the second half of the hook ("We spent
  $0" next to a title that explains the trip).
- **One focal point:** a face, an object or a number. Text never competes with it at the same size.
- Text is high-contrast: the style's shading behind it (the `shade` slider), and the live
  contrast check warns when it's set too low.

## Zones per format

| Format | Keep clear | Best text zone |
|---|---|---|
| YouTube 1280×720 | bottom-right ~150×62 (the duration badge; the template warns) | top half or left 50%; a split panel on the left |
| Story 1080×1920 | top 260 (profile and close), bottom 360 (caption and reply) | middle third |
| Pin 1000×1500 | bottom ~10% (Pinterest UI on hover) | top third or a solid panel (general practice; no current source) |
| Post / square | the 3:4 grid crop (~45px top and bottom) | lower third over a scrim, or a panel |

## Layout patterns

- **Left text, right subject** (`left`): the classic YouTube layout. The subject goes in the right 50%.
- **Top text, bottom subject:** text anchored to the top, the hero image fills the lower half. Good
  when the subject's face or product sits low in the photo.
- **Split panel** (`split`): a solid brand panel with the text, and the photo on the rest. The most brand-forward;
  the panel edge is styled per style (glass and playful slant it, the others keep it straight and mark it).
- **Type-led:** no photo or a photo as texture; giant 1–3 word title on brand colour. Ideal for
  brands with few photos and for listicle and number hooks.
- **Framed:** the photo inset in a frame (`photoFrame`) with the title block below or beside it. Reads
  as editorial and premium.
- **Before/after or this-vs-that:** two halves with labels; a strong curiosity gap.

## Rules

- The logo is small and in a corner (top-right default). It's never the focal point, and is optional
  on YouTube where the channel avatar already shows.
- The subtitle (if any) is half the title size or less, and never more than one line on YouTube.
- Uppercase titles need ≤ 4 words per line; sentence-case titles can run 5–6.
- Test the busiest and the emptiest photo from the brand's library; the template must hold up
  on both.
