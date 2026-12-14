# Brand Studio: plan

TNC Studio (the `/admin` area of thenovembercouple.com), rebuilt so it works for any brand, without changing code for each client.

## 1. The brief, improved

> Build **Brand Studio**: a standalone, multi-brand version of TNC Studio.
>
> **Onboarding.** A new brand starts from its **website URL**, which always works. A **GitHub repo** is optional and makes the results better. Also optional: **sample captions** (the best teacher for voice) and free-text **notes** (things the site doesn't say, such as "never mention price").
>
> **Extraction.** The system crawls the site and/or reads the repo, then produces a structured **Brand Kit**:
> - identity: what they do, offerings, audience, location, proof points
> - voice: personality, we-are / we're-not, words to use and avoid, emoji, spelling, CTAs, real sample lines
> - content pillars
> - truth and compliance rules
> - palette with roles, typography and logo
> - photography and visual feel
>
> Anything that was guessed carries a confidence note. The Kit replaces TNC's hand-written `BRAND.md`, `voice.md`, pillars and `tokens.ts`.
>
> **Review.** A person reviews and edits the Kit before anything is generated from it. Colours are checked for WCAG contrast, fonts are previewed, and the logo is chosen from what was found or uploaded.
>
> **Create.**
> 1. The **Idea engine** turns a rough idea into platform-native content packs: carousel, Reel/TikTok, YouTube, Pinterest, LinkedIn and newsletter. It writes in the brand's voice and lists what to verify before posting.
> 2. The **Canvas studio** makes carousels, thumbnails, question cards and giveaway cards. It renders in the brand's own colours, fonts and logo, enforces contrast, and exports PNG and MP4 at platform sizes.
>
> **Constraints.**
> - Brands are data, not code. No per-client code changes.
> - Never invent facts about the brand.
> - Respect robots.txt.
> - API keys stay on the server.
> - TNC is re-onboarded as brand #1, and its hand-written `BRAND.md` is the quality benchmark.

## 2. Website URL vs repo: recommendation

**The website URL is required and the repo is optional.** Every client has a site; few have a repo, and Squarespace, Shopify or Wix clients never will.

| | Website crawl | Repo |
|---|---|---|
| Works for every client | Yes | Only custom-built sites |
| Copy, offerings, voice | Good: what customers actually read | Good, plus drafts and content files |
| Exact colours | Approximate: CSS frequency, theme-color, variables | **Exact** design tokens (CSS variables, Tailwind config, theme files) |
| Fonts | Font names from CSS and Google Fonts links. Paid (Adobe) fonts are often hidden | **Exact**: `next/font`, `@font-face`, package names |
| Logo | Favicon, og:image, `<img>` tagged "logo". Often a PNG | **Original SVGs** in `public/` |
| Existing brand docs | Rarely published | Often there: `BRAND.md`, style guides, READMEs |

When both are given they are merged: tokens and logos come from the repo, and copy and voice come mostly from the live site. Repos can be public, or private with a GitHub token.

Coming later: brand-guideline **PDF upload** (agencies usually have one) and **social caption import**.

## 3. Architecture

```
Sources ──► Ingest ─────────────► SourceBundle ──► Extract (Claude) ──► Brand Kit (draft)
 website     lib/ingest/website.ts   pages, meta,       lib/extract/         lib/brand/kit.ts
 repo        lib/ingest/github.ts    colours, fonts,    + deterministic      │
 captions                            logos, socials,    colour roles         ▼
 notes                               repo docs/tokens   (lib/brand/theme.ts) Review UI (/b/[brand]/kit)
                                                                             │
                     ┌───────────────────────────────────────────────────────┤
                     ▼                                                       ▼
          Idea engine (lib/engine)                              Canvas studio (lib/studio)
          system prompt = rendered Kit                         COLORS/fonts/logo = Kit theme,
          → content pack (structured output)  ── "Open in Carousels" ──►  applied at runtime
```

- **Brand Kit** (`lib/brand/kit.ts`): one zod schema, stored per brand. It is rendered to Markdown for the model (`lib/brand/bible.ts`) and to a canvas theme for the studio (`lib/brand/theme.ts`).
- **Colour roles in code, not in the model.** Claude picks the brand colours and suggests roles. Code derives the gloss stops, the text-safe accent and the dark and light surfaces, and nudges any colour that fails WCAG AA. It reports each change it makes.
- **Fonts.** Kit fonts are Google Fonts families loaded at runtime. Paid fonts are mapped to the closest Google font, with a note.
- **Logo.** One logo file. A white version for dark backgrounds is made automatically (tinted on canvas), or the brand uploads its own.
- **Storage.** Behind `lib/brand/store.ts`. Phase 1 stores to disk (`data/brands/<id>/`); Phase 2 adds a Supabase version.
- **Engine.** Same pattern as TNC: Claude Opus 5.5, adaptive thinking, structured output, streaming NDJSON progress and refusal fallback. OpenRouter is still supported.

## 4. Phases

### Phase 1: built in this pass
1. Next.js 15 project, ported studio (canvas engine, templates, editors, workspace, video export), with every TNC constant replaced by the active brand's theme.
2. Ingest: website crawler (sitemap and links, robots.txt, about 20 pages) and GitHub reader (tree, scored file picks, raw fetch).
3. Extraction: Claude turns the sources into a Brand Kit draft, with confidence notes; code derives the colour roles and fixes contrast.
4. Brand list, onboarding form with live progress, and a Brand Kit editor (identity, voice, pillars, colours with contrast, fonts, logo).
5. Idea engine per brand (adds LinkedIn) and the carousel, thumbnail, question and giveaway tools per brand. Drafts are saved per brand.
6. Media library per brand: images found on the site, plus uploads.
7. Single-password login (env).

### Phase 2: production
- Supabase storage (kits, media in Storage, ideas history) and deploy to Netlify.
- Accounts and workspaces: agency, then clients, then brands, with roles.
- **Headless render** (Playwright) for JavaScript-only sites, plus **screenshots read by Claude vision** to capture layout feel, photo style and button shapes.
- Brand-guideline PDF ingestion. Instagram, LinkedIn and TikTok caption import via each platform's official API (scraping won't work).
- **Kit eval:** onboard TNC from its URL and repo, and score the result against the real `BRAND.md` and `voice.md`. Rerun it on every change to the extract prompt.
- Re-crawl and diff: "your site changed, update the Kit?"

### Phase 3: product
- Client approvals and comments, a content calendar, and scheduling and publishing (Meta Graph, LinkedIn, Pinterest APIs).
- Templates per brand (layout presets), with brand-locked editing for clients.
- Usage metering and billing per workspace.

## 5. Moving TNC over

thenovembercouple.com keeps its own `/admin` for now. Once Phase 2 is live:
1. Onboard TNC in Brand Studio from the site and repo.
2. Compare the result with `BRAND.md`.
3. Paste in the real captions.
4. Retire the in-repo studio, keeping the newsletter, which is TNC-specific (subscribers and Resend).
