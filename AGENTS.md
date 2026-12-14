# Brand Studio: notes for Codex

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
- **Studio drafts and ideas live in localStorage.** Key them with `studioKey()` so each brand keeps its own.
- **Model-facing zod schemas:**
  - No regex `pattern`.
  - Keep each schema small: one big schema fails with "compiled grammar is too large". That's why extraction is two parallel calls, `VoiceDraftSchema` and `LookDraftSchema` in [lib/brand/kit.ts](lib/brand/kit.ts).
  - Validate strictly in code afterwards (`BrandKitSchema` on save).
- **All AI calls go through `ask()`** in [lib/ai.ts](lib/ai.ts): Codex Opus 5.5, adaptive thinking, structured output, refusal fallback.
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
