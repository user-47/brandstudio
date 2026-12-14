"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { SyncButton } from "@/components/app/SyncButton";
import { useBrand } from "@/components/studio/BrandContext";
import type { BrandColor, BrandKit, Pillar } from "@/lib/brand/kit";
import { offeringText, slugify } from "@/lib/brand/kit";
import { themeFromKit } from "@/lib/brand/theme";
import { STYLES, type StyleId } from "@/lib/brand/styles";
import { contrast, isHex } from "@/lib/color";
import { packToCarousel } from "@/lib/engine/to-carousel";
import type { ContentPack } from "@/lib/engine/schema";
import { fontHref } from "@/lib/google-fonts";
import type { SavedAsset } from "@/lib/ingest/types";
import { applyTheme, loadAssets } from "@/lib/studio/draw";
import { FORMATS } from "@/lib/studio/formats";
import { renderSlide, slidePhotos } from "@/lib/studio/templates/carousel";

/**
 * Review and edit a brand's kit. Nothing here is final until saved; the live preview draws real
 * studio slides with the unsaved colours, fonts and logo so you can judge them before saving.
 */
export function KitEditor({
  initial,
  logoCandidates,
  warnings,
  isNew,
  managed = null,
}: {
  initial: BrandKit;
  logoCandidates: SavedAsset[];
  warnings: string[];
  isNew: boolean;
  /** Set when the kit comes from the brand's own source (single-brand mode): shown read-only. */
  managed?: { source: string } | null;
}) {
  const router = useRouter();
  const { brand, media } = useBrand();
  const [kit, setKit] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [history, setHistory] = useState<{ revision: number; updatedAt: string; status: string; name: string }[] | null>(null);
  const dirty = useMemo(() => JSON.stringify(kit) !== JSON.stringify(saved), [kit, saved]);
  const theme = useMemo(() => themeFromKit(kit), [kit]);

  // Put the saved theme back when leaving, so unsaved colours don't leak into the other tools.
  useEffect(() => () => applyTheme(brand.theme), [brand.theme]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = <K extends keyof BrandKit>(key: K, value: BrandKit[K]) => setKit((k) => ({ ...k, [key]: value }));
  const setIn = <K extends "identity" | "voice" | "rules" | "visual">(key: K, patch: Partial<BrandKit[K]>) => setKit((k) => ({ ...k, [key]: { ...k[key], ...patch } }));

  async function save(status?: BrandKit["status"]) {
    setBusy(true);
    setError("");
    const body = status ? { ...kit, status } : kit;
    const r = await fetch(`/api/brands/${kit.id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) {
      setError(j.error ?? "Couldn't save.");
      return false;
    }
    setKit(j.kit);
    setSaved(j.kit);
    setHistory(null);
    setHistoryOpen(false);
    router.refresh();
    return true;
  }

  async function toggleHistory() {
    const open = !historyOpen;
    setHistoryOpen(open);
    if (!open || history) return;
    setHistoryBusy(true);
    const r = await fetch(`/api/brands/${kit.id}/versions`);
    const j = await r.json().catch(() => ({}));
    setHistoryBusy(false);
    if (!r.ok) return setError(j.error ?? "Couldn't load version history.");
    setHistory(j.versions ?? []);
  }

  async function loadVersion(revision: number) {
    setHistoryBusy(true);
    const r = await fetch(`/api/brands/${kit.id}/versions?revision=${revision}`);
    const j = await r.json().catch(() => ({}));
    setHistoryBusy(false);
    if (!r.ok) return setError(j.error ?? "Couldn't load that version.");
    setKit({ ...j.kit, revision: saved.revision });
    setHistoryOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const setClaim = (id: string, patch: Partial<BrandKit["claims"][number]>) =>
    set("claims", kit.claims.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  async function uploadLogo(kind: "logo" | "logo-dark", file: File | undefined) {
    if (!file) return;
    if (dirty && !confirm("Uploading saves the logo now. Save your other edits first? (OK saves them too.)")) return;
    if (dirty) {
      const saved = await save();
      if (!saved) return;
    }
    const form = new FormData();
    form.set("kind", kind);
    form.set("file", file);
    const r = await fetch(`/api/brands/${kit.id}/upload`, { method: "POST", body: form });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setError(j.error ?? "Upload failed.");
    setKit(j.kit);
    setSaved(j.kit);
    setHistory(null);
    setHistoryOpen(false);
    router.refresh();
  }

  async function remove() {
    if (!confirm(`Delete ${kit.name}? Its kit, files and media library are removed. This can't be undone.`)) return;
    await fetch(`/api/brands/${kit.id}`, { method: "DELETE" });
    router.push("/");
  }

  const notes = kit.notes;
  const evidenceReview = kit.evidence.filter((e) => e.status === "needs_review").length;
  return (
    <div className="max-w-6xl pb-28">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-bronze">Brand kit · {kit.status === "approved" ? "approved" : "draft"} · rev {kit.revision}</p>
          <h1 className="display mt-2 text-3xl md:text-4xl">{kit.name}</h1>
          <p className="mt-2 max-w-2xl text-ink/70">
            {managed ? (
              <>Everything the idea engine writes and every design follows this.</>
            ) : (
              <>
                Built from {kit.sources.pages.length} page{kit.sources.pages.length === 1 ? "" : "s"}
                {kit.sources.repoFiles.length ? ` and ${kit.sources.repoFiles.length} repo files` : ""}. Everything the idea engine writes and every design follows this. Edit freely.
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <button type="button" className="text-link text-sm" onClick={toggleHistory}>
            {historyOpen ? "Hide history" : "Version history"}
          </button>
          <a href={`/api/brands/${kit.id}/bible`} className="text-link text-sm">
            Download brand bible (.md)
          </a>
        </div>
      </div>

      {managed && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-sheet bg-white/70 px-6 py-4 ring-1 ring-rule">
          <p className="max-w-2xl text-[0.9rem]">
            <strong>This kit comes from {managed.source}.</strong> Change it there, then sync to bring the changes in here.
          </p>
          <SyncButton brandId={kit.id} />
        </div>
      )}

      <fieldset disabled={Boolean(managed)} className="contents">
      {isNew && kit.status === "draft" && (
        <p className="mt-6 rounded-sheet bg-ok/10 px-6 py-4 text-[0.9rem] text-ink ring-1 ring-ok/30">
          The kit is ready. Read it through, fix anything that&rsquo;s off (especially the points below), then <strong>Approve</strong>.
        </p>
      )}

      {historyOpen && (
        <Panel
          title="Version history"
          description="Load a previous revision into the editor, review it, then save to make it current. Every save keeps a snapshot."
        >
          {historyBusy && !history ? (
            <p className="text-[0.85rem] text-stone">Loading…</p>
          ) : history && history.length ? (
            <ul className="divide-y divide-rule">
              {history.map((v) => (
                <li key={v.revision} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-[0.9rem] font-medium">
                      Revision {v.revision} · {v.name}
                    </p>
                    <p className="text-[0.75rem] text-stone">
                      {new Date(v.updatedAt).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" })} · {v.status}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={historyBusy || v.revision === kit.revision}
                    onClick={() => loadVersion(v.revision)}
                  >
                    {v.revision === kit.revision ? "Current" : "Load into editor"}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[0.85rem] text-stone">No saved versions yet.</p>
          )}
        </Panel>
      )}

      {(notes.length > 0 || warnings.length > 0) && (
        <Panel title="Check these first">
          <ul className="space-y-2 text-[0.88rem]">
            {warnings.map((w) => (
              <li key={w} className="flex gap-3">
                <Badge tone="low">source</Badge>
                <span>{w}</span>
              </li>
            ))}
            {notes.map((n, i) => (
              <li key={i} className="flex gap-3">
                <Badge tone={n.confidence}>{n.field}</Badge>
                <span>{n.note}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel
        title="Claims & evidence"
        description={`${kit.claims.length} reusable claim${kit.claims.length === 1 ? "" : "s"} · ${evidenceReview} extraction-time check${evidenceReview === 1 ? "" : "s"} need review. Approve claims before using them as facts.`}
      >
        {kit.claims.length === 0 ? (
          <p className="text-[0.85rem] text-stone">No claims yet. Save this kit once to build a claim registry from its identity, offerings, proof points and compliance rules, then review them.</p>
        ) : (
          <ul className="space-y-3">
            {kit.claims.map((c) => (
              <li key={c.id} className="rounded-xl bg-white/70 p-4 ring-1 ring-rule">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={c.supported ? "high" : "low"}>{c.kind}</Badge>
                    <span className="text-[0.72rem] text-stone">{c.supported ? "source found" : "needs a source"}</span>
                  </div>
                  <label className="flex items-center gap-2 text-[0.75rem] text-stone">
                    Review
                    <select
                      className="field !w-auto !py-1 !text-[0.78rem]"
                      value={c.status}
                      onChange={(e) => setClaim(c.id, { status: e.target.value as BrandKit["claims"][number]["status"] })}
                    >
                      <option value="proposed">Proposed</option>
                      <option value="approved">Approved</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </label>
                </div>
                <p className="mt-2 text-[0.88rem]">{c.text}</p>
                {c.sources.length > 0 && (
                  <ul className="mt-2 space-y-1 text-[0.75rem] text-stone">
                    {c.sources.map((s, i) => (
                      <li key={`${c.id}-${i}`}>
                        {s.url ? (
                          <a className="text-link" href={s.url} target="_blank" rel="noreferrer">
                            {s.label || s.url}
                          </a>
                        ) : (
                          <span>{s.label || s.path}</span>
                        )}
                        {s.quote ? <span> — “{s.quote}”</span> : null}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
        {kit.evidence.length > 0 && (
          <div className="mt-6">
            <p className="text-[0.72rem] font-semibold uppercase tracking-wide text-stone">Extraction checks</p>
            <ul className="mt-2 space-y-2">
              {kit.evidence.map((e) => (
                <li key={e.id} className="rounded-lg bg-white/60 p-3 text-[0.8rem] ring-1 ring-rule">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={e.status === "verified" ? "high" : "medium"}>{e.status === "verified" ? "verified" : "needs review"}</Badge>
                      <span className="text-stone">{e.field}</span>
                    </div>
                    {e.status === "needs_review" && (
                      <button
                        type="button"
                        className="text-[0.72rem] font-semibold text-sage hover:underline"
                        onClick={() => set("evidence", kit.evidence.map((x) => x.id === e.id ? { ...x, status: "verified" as const } : x))}
                      >
                        Mark reviewed
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-ink/80">{e.note}</p>
                  {e.sources.length > 0 && (
                    <p className="mt-1 text-[0.72rem] text-stone">{e.sources.length} source{e.sources.length === 1 ? "" : "s"}</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>

      <Panel title="Look" description="Colours, fonts and logo as the canvas studio draws them.">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <PaletteEditor palette={kit.visual.palette} onChange={(palette) => setIn("visual", { palette })} />
            {theme.fixes.length > 0 && (
              <div className="rounded-xl bg-champagne/15 p-4 text-[0.8rem] ring-1 ring-champagne/40">
                <p className="font-medium">Adjusted for legibility (WCAG AA) on canvas:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-ink/80">
                  {theme.fixes.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </div>
            )}
            <StylePicker value={theme.style} guessed={!kit.visual.style} onChange={(style) => setIn("visual", { style })} />
            <div className="grid gap-4 sm:grid-cols-2">
              {theme.style === "glass" && <Select label="Accent finish" value={kit.finish} options={[["flat", "Flat colour"], ["gloss", "Soft gloss gradient"]]} onChange={(v) => set("finish", v as BrandKit["finish"])} />}
              {theme.style !== "editorial" && theme.style !== "bold" && (
                <Select label="Corners" value={kit.visual.corners} options={[["sharp", "Sharp"], ["soft", "Soft"], ["round", "Round"]]} onChange={(v) => setIn("visual", { corners: v as BrandKit["visual"]["corners"] })} />
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FontField label="Heading font" font={kit.visual.display} onChange={(display) => setIn("visual", { display })} withCaps />
              <FontField label="Body font" font={kit.visual.body} onChange={(body) => setIn("visual", { body })} />
            </div>
            <LogoEditor kit={kit} candidates={logoCandidates} onPick={(src) => set("logo", { onDark: kit.logo?.onDark === "custom" ? "white" : kit.logo?.onDark ?? "white", src })} onMode={(onDark) => kit.logo && set("logo", { ...kit.logo, onDark })} onUpload={uploadLogo} />
          </div>
          <Preview kit={kit} photo={media[0]?.src} />
        </div>
        <Para label="Feel" value={kit.visual.feel} onChange={(feel) => setIn("visual", { feel })} />
        <Para label="Photography" value={kit.visual.photography} onChange={(photography) => setIn("visual", { photography })} />
      </Panel>

      <Panel title="Who they are">
        <Str label="Name" value={kit.name} onChange={(name) => set("name", name)} />
        <Str label="One-liner" value={kit.identity.oneLiner} onChange={(oneLiner) => setIn("identity", { oneLiner })} />
        <Para label="What they do" value={kit.identity.whatTheyDo} onChange={(whatTheyDo) => setIn("identity", { whatTheyDo })} rows={4} />
        <Para label="Audience" value={kit.identity.audience} onChange={(audience) => setIn("identity", { audience })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Str label="Location" value={kit.identity.location} onChange={(location) => setIn("identity", { location })} />
          <Lines label="Handles" hint="One per line" value={kit.handles} onChange={(handles) => set("handles", handles)} rows={2} />
        </div>
        <Lines
          label="Offerings"
          hint="One per line: Name: description"
          value={kit.identity.offerings.map((o) => offeringText(o))}
          onChange={(rows) => setIn("identity", { offerings: rows.map((r) => ({ name: r.split(":")[0].trim(), description: r.split(":").slice(1).join(":").trim(), url: kit.identity.offerings.find((o) => o.name === r.split(":")[0].trim())?.url ?? "" })) })}
          rows={5}
        />
        <Lines label="Proof points" hint="Verified facts only, one per line" value={kit.identity.proofPoints} onChange={(proofPoints) => setIn("identity", { proofPoints })} />
      </Panel>

      <Panel title="Voice" description="The single biggest lever on quality. Real captions beat any rule here.">
        <Str label="Summary" value={kit.voice.summary} onChange={(summary) => setIn("voice", { summary })} />
        <Str label="Who's speaking" value={kit.voice.speaker} onChange={(speaker) => setIn("voice", { speaker })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Lines label="They are" value={kit.voice.weAre} onChange={(weAre) => setIn("voice", { weAre })} rows={6} />
          <Lines label="They're not" value={kit.voice.weAreNot} onChange={(weAreNot) => setIn("voice", { weAreNot })} rows={6} />
        </div>
        <Lines label="Style rules" value={kit.voice.styleRules} onChange={(styleRules) => setIn("voice", { styleRules })} rows={5} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Lines label="Words they use" value={kit.voice.wordsUse} onChange={(wordsUse) => setIn("voice", { wordsUse })} />
          <Lines label="Words to avoid" value={kit.voice.wordsAvoid} onChange={(wordsAvoid) => setIn("voice", { wordsAvoid })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Str label="Emoji" value={kit.voice.emoji} onChange={(emoji) => setIn("voice", { emoji })} />
          <Select label="Spelling" value={kit.voice.spelling} options={["US", "UK", "Canadian", "Australian", "other"].map((s) => [s, s])} onChange={(spelling) => setIn("voice", { spelling: spelling as BrandKit["voice"]["spelling"] })} />
          <Str label="Units and formats" value={kit.voice.units} onChange={(units) => setIn("voice", { units })} />
        </div>
        <Lines label="Calls to action" value={kit.voice.ctas} onChange={(ctas) => setIn("voice", { ctas })} />
        <Lines label="Lines from their site" hint="Verbatim quotes" value={kit.voice.sampleLines} onChange={(sampleLines) => setIn("voice", { sampleLines })} rows={6} />
        <label className="block space-y-1.5">
          <span className="text-[0.82rem] font-medium">Real captions</span>
          <textarea
            className="field"
            rows={8}
            value={kit.captions.join("\n---\n")}
            onChange={(e) =>
              set(
                "captions",
                e.target.value
                  .split(/\n\s*---\s*\n/)
                  .map((c) => c.trim())
                  .filter(Boolean),
              )
            }
            placeholder={"Paste captions they've posted, separated by a line with ---"}
          />
        </label>
        <Para label="Notes from the brand team" value={kit.brief} onChange={(brief) => set("brief", brief)} placeholder="Things the engine must always follow." />
      </Panel>

      <Panel title="Content pillars">
        <PillarsEditor pillars={kit.pillars} onChange={(pillars) => set("pillars", pillars)} />
        <Lines label="Platforms" hint="One per line" value={kit.platforms} onChange={(platforms) => set("platforms", platforms)} rows={3} />
      </Panel>

      <Panel title="Truth and compliance">
        <Lines label="Never invent" value={kit.rules.truth} onChange={(truth) => setIn("rules", { truth })} />
        <Lines label="Compliance" value={kit.rules.compliance} onChange={(compliance) => setIn("rules", { compliance })} />
        <Lines label="Stay away from" value={kit.rules.avoid} onChange={(avoid) => setIn("rules", { avoid })} />
      </Panel>

      </fieldset>

      {!managed && (
      <>
      <div className="mt-10 flex justify-end">
        <button type="button" onClick={remove} className="text-[0.82rem] text-alert underline underline-offset-4">
          Delete this brand
        </button>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-paper/95 backdrop-blur lg:left-auto lg:right-0 lg:w-[calc(100%-84px)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-3">
          <p className="text-[0.82rem] text-stone" aria-live="polite">
            {error ? <span className="text-alert">{error}</span> : dirty ? "Unsaved changes" : "All changes saved"}
          </p>
          <div className="flex gap-2">
            {dirty && (
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setKit(saved)} disabled={busy}>
                Discard
              </button>
            )}
            <button type="button" className="btn btn-outline btn-sm" onClick={() => save()} disabled={busy || !dirty}>
              Save
            </button>
            {kit.status !== "approved" ? (
              <button type="button" className="btn btn-gloss btn-sm" onClick={() => save("approved")} disabled={busy}>
                Save and approve
              </button>
            ) : (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => save("draft")} disabled={busy}>
                Back to draft
              </button>
            )}
          </div>
        </div>
      </div>
      </>
      )}
    </div>
  );
}

// ─── pieces ──────────────────────────────────────────────────────────────────

function Panel({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="mt-8 space-y-5 rounded-sheet bg-white/70 p-6 ring-1 ring-rule md:p-8">
      <div>
        <h2 className="display text-xl">{title}</h2>
        {description && <p className="mt-1 text-[0.85rem] text-stone">{description}</p>}
      </div>
      {children}
    </section>
  );
}

function Badge({ tone, children }: { tone: "high" | "medium" | "low"; children: React.ReactNode }) {
  const cls = tone === "high" ? "bg-ok/10 text-ok" : tone === "medium" ? "bg-champagne/25 text-bronze" : "bg-alert/10 text-alert";
  return <span className={`h-fit shrink-0 rounded-full px-2 py-0.5 text-[0.68rem] font-medium uppercase tracking-wide ${cls}`}>{children}</span>;
}

function Str({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[0.82rem] font-medium">{label}</span>
      <input className="field" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function Para({ label, value, onChange, rows = 3, placeholder }: { label: string; value: string; onChange: (v: string) => void; rows?: number; placeholder?: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[0.82rem] font-medium">{label}</span>
      <textarea className="field" rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** A list edited as text, one item per line. */
function Lines({ label, hint, value, onChange, rows = 4 }: { label: string; hint?: string; value: string[]; onChange: (v: string[]) => void; rows?: number }) {
  const [text, setText] = useState(value.join("\n"));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current && value.join("\n") !== text.split("\n").filter((l) => l.trim()).join("\n")) setText(value.join("\n"));
    last.current = value;
  }, [value, text]);
  return (
    <label className="block space-y-1.5">
      <span className="text-[0.82rem] font-medium">
        {label} {hint && <span className="font-normal text-stone">· {hint}</span>}
      </span>
      <textarea
        className="field"
        rows={rows}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const next = e.target.value
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean);
          last.current = next;
          onChange(next);
        }}
      />
    </label>
  );
}

/** The brand's design style: how every canvas is drawn, independent of its colours and fonts. */
function StylePicker({ value, guessed, onChange }: { value: StyleId; guessed: boolean; onChange: (s: StyleId) => void }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-[0.82rem] font-medium">Design style</legend>
      <p className="text-[0.75rem] text-stone">
        How labels, cards, buttons, dividers and backgrounds are drawn. Colours and fonts stay the brand&rsquo;s own.
        {guessed && " This one was guessed from the kit; pick the one that fits."}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {STYLES.map((s) => (
          <label key={s.id} className={`flex cursor-pointer gap-3 rounded-xl bg-white p-3 ring-1 ${value === s.id ? "ring-2 ring-champagne" : "ring-rule hover:ring-champagne/70"}`}>
            <input type="radio" name="design-style" className="mt-1" checked={value === s.id} onChange={() => onChange(s.id)} />
            <span>
              <span className="block text-[0.85rem] font-medium">{s.label}</span>
              <span className="block text-[0.75rem] leading-snug text-stone">{s.hint}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Select({ label, value, options, onChange }: { label: string; value: string; options: string[][]; onChange: (v: string) => void }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[0.82rem] font-medium">{label}</span>
      <select className="field" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

const ROLES: BrandColor["role"][] = ["dark", "light", "accent", "secondary", "neutral"];

function PaletteEditor({ palette, onChange }: { palette: BrandColor[]; onChange: (p: BrandColor[]) => void }) {
  const edit = (i: number, patch: Partial<BrandColor>) => onChange(palette.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const dark = palette.find((c) => c.role === "dark")?.hex;
  const light = palette.find((c) => c.role === "light")?.hex;
  return (
    <div className="space-y-2">
      <p className="text-[0.82rem] font-medium">Palette</p>
      <p className="text-[0.75rem] text-stone">One dark (text), one light (background) and one accent are required. Ratios show contrast with the dark and light colours.</p>
      <ul className="space-y-2">
        {palette.map((c, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-2 ring-1 ring-rule">
            <input type="color" aria-label={`${c.name} colour`} value={isHex(c.hex) ? c.hex : "#000000"} onChange={(e) => edit(i, { hex: e.target.value.toUpperCase() })} className="h-9 w-11 cursor-pointer rounded-lg border-0 bg-transparent p-0" />
            <input className="field !w-28 !py-1.5 font-mono text-[0.8rem]" value={c.hex} onChange={(e) => edit(i, { hex: e.target.value.trim().toUpperCase() })} aria-label="Hex" />
            <input className="field !w-40 min-w-0 flex-1 !py-1.5 text-[0.85rem]" value={c.name} onChange={(e) => edit(i, { name: e.target.value })} aria-label="Name" />
            <select className="field !w-auto !py-1.5 text-[0.82rem]" value={c.role} onChange={(e) => edit(i, { role: e.target.value as BrandColor["role"] })} aria-label="Role">
              {ROLES.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
            {isHex(c.hex) && (
              <span className="text-[0.7rem] tabular-nums text-stone" title={c.evidence}>
                {dark && c.role !== "dark" ? `${contrast(c.hex, dark).toFixed(1)}:1 dk` : ""} {light && c.role !== "light" ? `${contrast(c.hex, light).toFixed(1)}:1 lt` : ""}
              </span>
            )}
            <button type="button" className="ml-auto px-2 text-lg text-stone hover:text-alert" aria-label={`Remove ${c.name}`} onClick={() => onChange(palette.filter((_, j) => j !== i))}>
              ×
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="text-[0.8rem] font-medium text-bronze" onClick={() => onChange([...palette, { hex: "#888888", name: "New colour", role: "secondary", evidence: "added by hand" }])}>
        + Add colour
      </button>
    </div>
  );
}

function FontField({ label, font, onChange, withCaps }: { label: string; font: BrandKit["visual"]["display"]; onChange: (f: BrandKit["visual"]["display"]) => void; withCaps?: boolean }) {
  return (
    <div className="space-y-1.5">
      <label className="block space-y-1.5">
        <span className="text-[0.82rem] font-medium">{label}</span>
        <input className="field" value={font.family} onChange={(e) => onChange({ ...font, family: e.target.value })} placeholder="Google Fonts family" />
      </label>
      {/* Loads the font for the preview; React hoists it into <head>. */}
      {font.family.trim().length > 1 && <link rel="stylesheet" href={fontHref(font.family.trim())} precedence="default" />}
      <p className="truncate text-[1.35rem]" style={{ fontFamily: `"${font.family}", var(--font-ui)`, fontWeight: withCaps ? 700 : 400, textTransform: withCaps && font.uppercase ? "uppercase" : undefined }}>
        The quick brown fox
      </p>
      {font.original && <p className="text-[0.72rem] text-stone">Their site uses {font.original}; this is the closest Google font.</p>}
      {withCaps && (
        <label className="flex items-center gap-2 text-[0.8rem]">
          <input type="checkbox" checked={font.uppercase} onChange={(e) => onChange({ ...font, uppercase: e.target.checked })} /> Headings in capitals
        </label>
      )}
    </div>
  );
}

function LogoEditor({
  kit,
  candidates,
  onPick,
  onMode,
  onUpload,
}: {
  kit: BrandKit;
  candidates: SavedAsset[];
  onPick: (src: string) => void;
  onMode: (m: "white" | "original" | "custom") => void;
  onUpload: (kind: "logo" | "logo-dark", f: File | undefined) => void;
}) {
  const t = themeFromKit(kit);
  const logo = kit.logo;
  const onDarkSrc = logo?.onDark === "custom" && logo.darkSrc ? logo.darkSrc : logo?.src;
  return (
    <div className="space-y-3">
      <p className="text-[0.82rem] font-medium">Logo</p>
      <div className="grid grid-cols-2 gap-2">
        <div className="grid h-24 place-items-center rounded-xl p-4 ring-1 ring-rule" style={{ background: t.colors.page }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- private brand file */}
          {logo ? <img src={logo.src} alt="Logo on light" className="max-h-16 max-w-full object-contain" /> : <span className="text-sm text-stone">No logo</span>}
        </div>
        <div className="grid h-24 place-items-center rounded-xl p-4" style={{ background: t.colors.dark }}>
          {logo && onDarkSrc && (
            // eslint-disable-next-line @next/next/no-img-element -- private brand file
            <img src={onDarkSrc} alt="Logo on dark" className="max-h-16 max-w-full object-contain" style={logo.onDark === "white" ? { filter: "brightness(0) invert(1)" } : undefined} />
          )}
        </div>
      </div>
      {logo && (
        <Select
          label="On dark backgrounds"
          value={logo.onDark}
          options={[["white", "Draw it white"], ["original", "Use as is"], ...(logo.darkSrc ? [["custom", "Use the uploaded dark-background version"]] : [])]}
          onChange={(v) => onMode(v as "white" | "original" | "custom")}
        />
      )}
      {candidates.length > 0 && (
        <div>
          <p className="text-[0.75rem] text-stone">Found during onboarding. Click to use:</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {candidates.map((c) => (
              <li key={c.src}>
                <button type="button" title={`${c.from} (${c.why})`} onClick={() => onPick(c.src)} className={`grid h-14 w-24 place-items-center rounded-lg bg-white p-2 ring-1 ${logo?.src === c.src ? "ring-2 ring-champagne" : "ring-rule hover:ring-champagne/70"}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- private brand file */}
                  <img src={c.src} alt="" className="max-h-10 max-w-full object-contain" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap gap-3 text-[0.8rem]">
        <label className="cursor-pointer font-medium text-bronze">
          Upload logo
          <input type="file" accept=".svg,image/svg+xml,image/png,image/webp" className="sr-only" onChange={(e) => onUpload("logo", e.target.files?.[0])} />
        </label>
        <label className="cursor-pointer font-medium text-bronze">
          Upload a version for dark backgrounds
          <input type="file" accept=".svg,image/svg+xml,image/png,image/webp" className="sr-only" onChange={(e) => onUpload("logo-dark", e.target.files?.[0])} />
        </label>
      </div>
    </div>
  );
}

function PillarsEditor({ pillars, onChange }: { pillars: Pillar[]; onChange: (p: Pillar[]) => void }) {
  const edit = (i: number, patch: Partial<Pillar>) => onChange(pillars.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  return (
    <div className="space-y-3">
      {pillars.map((p, i) => (
        <div key={i} className="grid gap-2 rounded-xl bg-white p-3 ring-1 ring-rule sm:grid-cols-[14rem_minmax(0,1fr)_auto]">
          <input className="field" value={p.title} aria-label="Pillar title" onChange={(e) => edit(i, { title: e.target.value, slug: slugify(e.target.value) })} />
          <input className="field" value={p.description} aria-label="Pillar description" onChange={(e) => edit(i, { description: e.target.value })} />
          <button type="button" className="px-2 text-lg text-stone hover:text-alert" aria-label={`Remove ${p.title}`} onClick={() => onChange(pillars.filter((_, j) => j !== i))}>
            ×
          </button>
        </div>
      ))}
      <button type="button" className="text-[0.8rem] font-medium text-bronze" onClick={() => onChange([...pillars, { slug: `pillar-${pillars.length + 1}`, title: "New pillar", description: "" }])}>
        + Add pillar
      </button>
    </div>
  );
}

/** Three real studio slides drawn with the unsaved kit. */
function Preview({ kit, photo }: { kit: BrandKit; photo?: string }) {
  const refs = useRef<(HTMLCanvasElement | null)[]>([]);
  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      const theme = themeFromKit(kit);
      applyTheme(theme);
      const host = document.querySelector<HTMLElement>("[data-studio-fonts]");
      host?.style.setProperty("--font-display-face", `"${theme.fonts.display}", var(--font-ui), sans-serif`);
      host?.style.setProperty("--font-body-face", `"${theme.fonts.body}", var(--font-ui), sans-serif`);
      const pillar = kit.pillars[0];
      const pack: ContentPack = {
        angle: "",
        pillar: pillar?.slug ?? "",
        hooks: [],
        checkBeforePosting: [],
        brandNotes: [],
        carousel: {
          slides: [
            { kind: "cover", eyebrow: pillar?.title ?? kit.name, title: kit.identity.offerings[0]?.name || kit.name, body: kit.voice.ctas[0] ?? "", cta: "", photoIdea: "" },
            { kind: "text", eyebrow: "Tip 01", title: kit.voice.sampleLines[0]?.slice(0, 60) || kit.identity.oneLiner.slice(0, 60), body: kit.identity.whatTheyDo.slice(0, 200), cta: "", photoIdea: "" },
            { kind: "end", eyebrow: "", title: "Save this", body: kit.identity.oneLiner.slice(0, 120), cta: kit.voice.ctas[0]?.slice(0, 18) || "Learn more", photoIdea: "" },
          ],
        },
      };
      const c = packToCarousel(pack, photo ? { 0: { src: photo, x: 0.5, y: 0.5, zoom: 1 } } : {});
      c.handle = kit.handles[0] ?? "";
      const a = await loadAssets(c.slides.flatMap((s) => slidePhotos(s, c))).catch(() => null);
      if (!a || cancelled) return;
      const f = FORMATS[c.format];
      for (let i = 0; i < c.slides.length; i++) {
        const cv = refs.current[i];
        if (!cv) continue;
        cv.width = f.w;
        cv.height = f.h;
        const ctx = cv.getContext("2d")!;
        ctx.clearRect(0, 0, f.w, f.h);
        renderSlide(ctx, c, i, a);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [kit, photo]);
  return (
    <div>
      <p className="text-[0.82rem] font-medium">Preview</p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <canvas key={i} ref={(el) => void (refs.current[i] = el)} className="aspect-[4/5] w-full rounded-lg bg-taupe/30 shadow-tile" aria-label={`Sample slide ${i + 1}`} />
        ))}
      </div>
      <p className="mt-2 text-[0.72rem] text-stone">Real studio templates with the kit as it is now, including unsaved changes.</p>
    </div>
  );
}
