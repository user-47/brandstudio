# Question and giveaway cards

Code: `lib/studio/templates/question.ts` (variants `ask`, `poll`, `thisorthat`, `answer`) and
`giveaway.ts`. Formats: post, square, story. Both are also carousel slide kinds.

## Question cards

Their job is to start a conversation, so the reply action must be obvious.

| Variant | Focal element | Notes |
|---|---|---|
| `ask` | the big eyebrow ("Ask us anything") + the question box | The input field (`field()`) imitates the Stories question sticker; keep it. |
| `poll` | the question | 2–4 options as `card` rows with `badge` letters. Options ≤ ~22 characters. |
| `thisorthat` | the two photos | The "or" badge sits where the tiles meet. Labels are 1–2 words, poster type. Stacks on story. |
| `answer` | the quoted question | The answer is body copy; long answers belong on two slides (the template warns). |

- The poster-type eyebrow is the hook on `ask`/`poll`/`thisorthat`. Keep it 2–4 words.
- The footer (logo + handle) is furniture: it stays at the bottom and never grows.
- On story format, everything stays inside the 260/360 safe band. Polls with 4 options are tight;
  prefer 2–3.

## Giveaway cards

Their job is clarity and compliance first, excitement second.

- Hierarchy: **the headline ("Giveaway") → the prize → how to enter → the deadline → the fine print.**
- The steps panel (`card`) holds ≤ 4 steps with `badge` numbers; each step is ≤ 2 lines.
- The deadline is a `drawButton` pill. It's the one accent CTA on the card.
- The fine print (eligibility, skill-testing question, platform disclaimer) is never removed by
  a variant. It can be smaller (≥ 22k) but must stay legible and inside the band.
- A partnered giveaway shows "#ad" and the partner label (via `drawLabel`) in the top row.
  Never hide it.

## Variety ideas that keep the function

- Poll as a **bento** of option tiles (2×2) instead of rows, for 4 short options.
- This-or-that with the **split full-bleed** (each photo takes half the canvas, no tiles).
- Answer as a **chat bubble** pair (the question as a bubble, the answer below), for casual brands
  (playful, minimal).
- Giveaway with the **prize photo framed** (`photoFrame`) top, the steps below, for brands with good
  product photos.

Each must keep the reply or entry mechanics unmistakable, and pass the contrast check.
