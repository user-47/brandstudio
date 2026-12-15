# Brand Studio

On-brand social content for any brand, built from its website (and, optionally, its GitHub repo). This is the multi-brand version of TNC Studio (thenovembercouple.com's `/admin`). The plan and the reasons behind it are in [PLAN.md](PLAN.md).

## How it works

1. **New brand.** Give it a website, a repo, or both, plus optional real captions and notes.
2. **Ingest.**
   - [lib/ingest/website.ts](lib/ingest/website.ts) reads robots.txt, the sitemap and links, then about 20 pages chosen to say the most about the brand. It collects text, CSS colour and font evidence, logo candidates, photos and social links.
   - [lib/ingest/github.ts](lib/ingest/github.ts) reads brand docs, design tokens, CSS, `next/font` imports, page copy and logo files.
3. **Extract.** [lib/extract/brand.ts](lib/extract/brand.ts) makes two parallel Claude Opus 5.5 calls, one for identity and voice and one for the look, producing a Brand Kit ([lib/brand/kit.ts](lib/brand/kit.ts)). Code then repairs what it can check: colour roles, whether fonts exist on Google Fonts, and the logo choice.
4. **Review.** The kit editor (`/b/<brand>/kit`) shows notes to check, a palette with contrast ratios, fonts, the logo, and a live preview of real studio slides. Approve the kit when it's right.
5. **Create.**
   - The idea engine writes content packs from the kit, rendered as a brand bible ([lib/brand/bible.ts](lib/brand/bible.ts)).
   - The canvas tools (carousels, thumbnails, question and giveaway cards) draw in the brand's theme ([lib/brand/theme.ts](lib/brand/theme.ts)). The theme nudges any colour that would fail WCAG AA and lists each change. Each brand also picks a **design style** (soft glass, editorial, minimal, bold poster, tech grid or playful) that sets how labels, cards, buttons, dividers, backgrounds and slide numbers are drawn ([lib/brand/styles.ts](lib/brand/styles.ts), [lib/studio/style.ts](lib/studio/style.ts)). Text slides and covers also have layout variants (big number, quote, stat, photo split, checklist, Plan A/B/C; type-only and framed covers), picked from live previews or dealt by the idea engine and the Shuffle button. Any carousel or thumbnail can use another design style. The **Inspiration** page turns designs you upload into new layouts for the brand (drawn from a layout spec, so anything from a photo collage to colour blocking), saved to the brand's layout pickers. `npm run gallery -- <brand>` renders every layout in every style.

## Run it

```bash
npm install
cp .env.example .env.local   # fill in STUDIO_PASSWORD, STUDIO_SESSION_SECRET, ANTHROPIC_API_KEY (or OPENROUTER_API_KEY)
npm run dev                  # http://localhost:3000
```

```bash
npm test          # vitest: theme contrast, colour parsing, CSS evidence, crawl and repo scoring, carousel, zip
npm run typecheck
npm run lint
```

## Where things are

| | |
|---|---|
| `data/brands/<id>/` | Phase 1 storage: `kit.json`, `sources.json` (what ingestion found), `files/` (logos, media). Gitignored. Behind [lib/brand/store.ts](lib/brand/store.ts) |
| [lib/ai.ts](lib/ai.ts) | Structured output from Claude (Anthropic or OpenRouter). Streaming, adaptive thinking, refusal fallback |
| [lib/studio/](lib/studio/) | Canvas engine and templates, ported from TNC. Colours come from `applyTheme`, the look of each element from the brand's design style ([style.ts](lib/studio/style.ts)), drafts are scoped per brand ([scope.ts](lib/studio/scope.ts)) |
| [.claude/skills/](.claude/skills/) | `creative-director` (art direction for the canvas templates) , `/design-reflect` (records design feedback) and `openmotion` (reel and video creation through OpenMotion; needs its MCP server connected) |
| [components/studio/](components/studio/) | Studio UI (editors, workspace, idea engine) |
| [components/app/](components/app/) | Onboarding, kit editor, media library |

## Trust and revisions

- **Evidence.** Extraction checks sample lines against the source corpus and only keeps palette colours that came from the extracted candidates. `lib/brand/evidence.ts` builds a claim registry from identity, offerings, proof points and compliance rules. Claims stay `proposed` until a person approves or rejects them; only approved claim-backed text reaches the brand bible. Legacy kits stay silent on those fields until a save backfills the registry and a reviewer approves it. Editing a claim-backed field creates a new proposed claim. Editing evidence-bearing fields marks extraction-time checks for re-review, and the kit editor can mark them reviewed. Compliance rules always apply as constraints; their claim rows still gate review and export. Review counts reconcile the registry against current kit fields before counting. Blank offerings are skipped instead of becoming empty claims. Matching ignores invisible Unicode format characters, keeps title/description/heading/body fields separate so quotes cannot be stitched across them, and does not let short numeric claims match inside Western or Indian digit groups; 4+ digit neighbours stay separate, so a year plus a count still matches.
- **Version history.** Every kit save takes a per-brand OS file lock (`flock`, released by the kernel if a process dies), allocates the next revision, writes the snapshot and atomically replaces `data/brands/<id>/kit.json`. Locks live in `data/brands/.locks` so a delete cannot unlink a waiter's lock. Deletes, kit saves, source writes and file/media writes share that lock; file writes refuse to recreate a deleted brand folder. Onboarding claims an id with an atomic `mkdir`, and media/inspiration/layout mutations are serialized read-modify-write operations, so concurrent uploads do not lose entries. The kit editor's **Version history** loads an older revision into the editor; saving makes it current. `GET /api/brands/<id>/versions` lists revisions, and `?revision=N` returns one. Snapshots are only served when their `kit.id` matches the requested brand. Saves must include the revision they started from; a stale editor receives HTTP 409 instead of overwriting a newer save.
- **Preflight.** `POST /api/brands/<id>/validate` checks a content pack against the studio's hard limits and rejects layouts that do not belong to the slide kind. Idea generation returns the same deterministic checks, and error-level packs cannot open in the Carousel studio. Saved packs are schema-validated and revalidated per entry on load, so one malformed record cannot hide the rest of the history. Canvas exports require an approved kit, reviewed claims and a clean render for every requested format, including every slide in a carousel ZIP.

## Single-brand mode and brand sources

For a link you share with one brand's own team (their marketing people, say), run a separate deployment with:

- `BRAND_LOCK=<brand id>`: the studio shows only that brand. `/`, `/new` and other brands redirect to it; the API refuses other brands, brand creation, and kit edits, deletes and logo uploads. Content, photo uploads, inspiration and layouts work as usual. The kit page is read-only. Give this deployment its own `STUDIO_PASSWORD`.
- `BRAND_SOURCE`: where the brand keeps its kit, so there is one source of truth. It points at a `studio-kit.json` manifest, either a local path or `github:owner/repo@branch/path/to/studio-kit.json` (a private repo needs `GITHUB_TOKEN` with Contents: read-only). The manifest names a tokens file for colours and fonts, the logo files, the approved photos, Markdown files passed to the engine as the brand team's notes, and the kit's words. Every path is relative to the manifest. See [lib/brand/source.ts](lib/brand/source.ts) for the format.

**Sync from source** on the kit page (`POST /api/brands/<id>/sync`) rebuilds the kit from the source as an approved kit with approved claims, replaces the logo, and sets the media library to the source photos plus anything uploaded here. A new locked studio syncs itself on the first visit.

## Deploy (Render, with a disk)

The idea engine holds one model call open for minutes and storage is the local disk with `flock`, so it needs a long-running Linux server, not serverless functions (Netlify cuts functions off after about a minute and proxied requests after 26 seconds).

1. New **Web Service** from this repo. Runtime Node, build `npm ci && npm run build`, start `npm start`, a paid instance (disks need one).
2. Add a **Disk** mounted at `/var/data` (1 GB is plenty to start) and set `BRAND_DATA_DIR=/var/data`.
3. Set `STUDIO_PASSWORD`, `STUDIO_SESSION_SECRET`, `ANTHROPIC_API_KEY` (or `OPENROUTER_API_KEY`), and for single-brand mode `BRAND_LOCK`, `BRAND_SOURCE` and `GITHUB_TOKEN`.
4. Optional: a custom domain in the service's settings.

A service with a disk runs one instance and has a short pause on each deploy.

## Security notes

- Every page and API route requires a session ([middleware.ts](middleware.ts)).
- User-supplied URLs are fetched only from public hosts: private, loopback and link-local addresses are refused ([lib/ingest/http.ts](lib/ingest/http.ts)). Responses are size-capped and time out.
- Scraped and uploaded SVGs are sanitised. Brand files are served with a sandboxing CSP and `nosniff`.
- Repo configs are read as text and never executed. GitHub tokens given at onboarding are used once and not stored.

## Known limits (Phase 1)

- **JavaScript-only sites** come back thin, and the kit says so. Headless rendering and screenshot analysis are planned for Phase 2.
- **Paid fonts** (Adobe, custom) are swapped for the closest Google font, with a note.
- **Heading weight:** templates draw headings bold. A display font that only has a regular weight is synthesised bold.
- **Storage is local disk** with `flock` locks, so it needs a Linux server with a disk (see Deploy). `flock` isn't on Windows, so saving fails there outside WSL. Supabase storage comes in Phase 2.
- **Ideas and drafts** live in the browser's localStorage, per brand.
