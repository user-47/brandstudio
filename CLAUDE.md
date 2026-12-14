# Brand Studio: notes for Claude

Multi-brand version of TNC Studio (the `/admin` of `E:\The November Couple\thenovembercouple.com`). Give it a brand's website and optional GitHub repo, and it builds a Brand Kit. The kit then drives an idea engine and canvas design tools. Read [PLAN.md](PLAN.md) for the plan and phases and [README.md](README.md) for the file map.

## Status (2026-12-10)

Phase 1 is built and verified:
- typecheck, lint, `next build` and 24 vitest tests pass
- end-to-end onboarding of thenovembercouple.com works, both website-only and website plus repo
- idea generation works
- every route was smoke-tested

**Not yet checked in a browser:** canvas rendering in the kit preview and the studio tools (brand colours, fonts, wide logos). Do this first.

Local data from testing: `data/brands/thenovembercouple` (site and repo) and `data/brands/thenovembercouple-2` (site only; set to approved with capitalised headings during a save test). Both are gitignored.

Git is initialised and **nothing is committed yet**. The user pushes to GitHub themselves; commit only when asked.

## Commands

```bash
npm run dev        # http://localhost:3000; sign in with STUDIO_PASSWORD from .env.local
npm test           # vitest
npm run typecheck
npm run lint
npm run build
```

`.env.local` exists and holds STUDIO_PASSWORD, STUDIO_SESSION_SECRET and the AI keys (OpenRouter wins if both are set). See `.env.example`.

## Rules for working here

- **Brands are data, never code.** Nothing brand-specific goes in source. Defaults use `@yourbrand` / `yourbrand.com` and are filled per brand by `brandify()` ([lib/studio/scope.ts](lib/studio/scope.ts)).
- **Canvas colours come only from `COLORS`**, set by `applyTheme()` ([lib/studio/draw.ts](lib/studio/draw.ts)). Use the roles (`dark`, `page`, `raised`, `muted`, `accent`, `accentHi/Mid/Lo`, `accentText`, `accentLine`, `stone`, `rule`), never hex values.
  - `buildColors()` ([lib/brand/theme.ts](lib/brand/theme.ts)) owns contrast.
  - `gloss()` is only ever drawn against `dark`.
- **Templates own layout; the design style owns looks.** Draw labels, cards, buttons, badges, dividers, bullets, photo frames, backgrounds and slide numbers through [lib/studio/style.ts](lib/studio/style.ts) (`drawLabel`, `card`, `drawButton`, `badge`, `divider`, `bullet`, `photoFrame`, `backdrop`, `pager`), never with `glass()` / `glossPill()` directly, or every brand ends up looking like TNC. Poster and heading type come from `poster()` / `heading()`.
  - Styles are listed in [lib/brand/styles.ts](lib/brand/styles.ts) and stored as `kit.visual.style`. Older kits have none; `inferStyle()` guesses one from `visual.feel`.
  - "glass" is TNC's original look and must stay pixel-identical. Adding a style means a case in each primitive in style.ts.
  - Text in every style sits on `dark`, `page`, a shaded photo, or `accentMid` with `dark` text. `accent` and `secondary` are for shapes only.
- **Design work goes through the creative-director skill** ([.claude/skills/creative-director/](.claude/skills/creative-director/SKILL.md)): it holds the design principles, format rules, trend recipes and the user's confirmed design preferences (`references/learnings.md`). The user runs `/design-reflect` to record feedback.
- **Layout variants:** text slides have `variant` (standard, number, quote, stat, split, checklist, plans; [slides.ts](lib/studio/templates/slides.ts)); thumbnails and covers have `layout` (left, bottom, split, type, framed). A missing variant renders standard, so old drafts never change.
  - The editors show them as live previews ([LayoutPreviews.tsx](components/studio/LayoutPreviews.tsx)); `trend: true` adds a "Trending" tag.
  - [lib/studio/layouts.ts](lib/studio/layouts.ts): `fits()` (layouts that suit a slide's words), `suits()` (checks a layout chosen by the engine or a match), `dealLayouts()` (the Shuffle button: no layout twice in a row).
  - The idea engine picks a `layout` per slide (`SLIDE_LAYOUTS` in [schema.ts](lib/engine/schema.ts)); [to-carousel.ts](lib/engine/to-carousel.ts) falls back to standard when the words don't suit it.
- **Per-design style:** `CarouselDraft.style` and `ThumbnailDraft.style` override the brand's style through `withStyle()` ([style.ts](lib/studio/style.ts)). Covers inside a carousel always follow the carousel.
- **Inspiration board** (`/b/<brand>/inspiration`): each uploaded reference gets two Claude calls in parallel ([lib/inspiration/match.ts](lib/inspiration/match.ts), `ask()` with `images`):
  - `matchDesign`: the nearest built-in style and layout (`DesignMatch`, [reference.ts](lib/studio/reference.ts)).
  - `designLayout`: a **new layout** as data (`LayoutSpec`, [lib/studio/custom.ts](lib/studio/custom.ts)): blocks with percent boxes and roles (eyebrow, title, body, list, cta, handle, photo 1–3, shape, rule, logo). "Try again" re-runs it with an optional note.
  - Stored in `files/inspiration/index.json`; saved layouts in `files/layouts/index.json` (`/api/brands/[brand]/layouts`, brand-only). `favouriteLayouts()` feeds the idea engine's prompt.
- **Custom layouts** are text-slide `variant: "custom"` / thumbnail `layout: "custom"`, with the spec copied into the draft (`custom`) and photos 2–3 in `photos`. `renderCustom()` draws any spec through the style primitives, fits text to its box, squeezes the text column into the safe area, and puts a panel or shade behind text that wouldn't pass contrast. Specs are data, never code: don't add anything that evaluates model output.
- **See every design before calling it done:** with `npm run dev` running, open `/b/<brand>/gallery` (dev only) or run `npm run gallery -- <brand>`. That saves PNGs to `exports/gallery/<brand>/` and prints contrast issues and template warnings. `--compare <dir>` lists specimens whose pixels changed since an earlier run. Add a specimen to [lib/studio/gallery.ts](lib/studio/gallery.ts) for every new variant.
- **Studio drafts and ideas live in localStorage.** Key them with `studioKey()` so each brand keeps its own.
- **Model-facing zod schemas:**
  - No regex `pattern`.
  - Keep each schema small: one big schema fails with "compiled grammar is too large". That's why extraction is two parallel calls, `VoiceDraftSchema` and `LookDraftSchema` in [lib/brand/kit.ts](lib/brand/kit.ts).
  - Validate strictly in code afterwards (`BrandKitSchema` on save).
- **All AI calls go through `ask()`** in [lib/ai.ts](lib/ai.ts): Claude Opus 5.5, adaptive thinking, structured output, refusal fallback.
- **Fetching user-supplied URLs:** always use `safeFetch` / `fetchText` ([lib/ingest/http.ts](lib/ingest/http.ts)). They block private addresses, cap response size and time out.
- **Server-only modules** import `"server-only"`; vitest aliases it to `test/empty.ts`.
- **Brand files** are served by `app/api/brands/[brand]/files`. Use plain `<img>`, not `next/image`: the optimiser doesn't send the session cookie.
- **Storage goes through [lib/brand/store.ts](lib/brand/store.ts) only**, so a Supabase version can replace it.
- **Writing style for UI copy:** plain, short, specific. TNC used Canadian spelling, but this app's own copy is neutral.

## Windows gotchas

- Stopping a background `next start` can leave `node` holding the port. Find it with `netstat -ano | grep :<port>`, then `Stop-Process -Id <pid>`.
- Building while a server runs from `.next` corrupts it (`routesManifest.dataRoutes is not iterable`). Fix: stop the server, `rm -rf .next`, rebuild.
- The zip test reads archives back with Python; it uses `python` on Windows and skips if none is found.

## Next steps (in order)

1. Check the canvases in a browser: the kit preview, carousel, thumbnails, logo placement for wide wordmarks, and `finish` / `corners`.
2. Decide on an initial commit (ask the user).
3. Phase 2, from PLAN.md:
   - Supabase storage and accounts
   - Netlify deploy (the user hosts on Netlify)
   - headless render and screenshot vision for JavaScript-only sites
   - brand-guideline PDF upload
   - a kit eval against TNC's `BRAND.md`
   - re-run extraction from stored `sources.json`
4. Known gaps:
   - Heading weight is fixed at 700 in templates; respect `visual.display.weight`.
   - An onboarding error deletes the crawl; keep sources so it can retry.
   - Idea history is browser-only.
