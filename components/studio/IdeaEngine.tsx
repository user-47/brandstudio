"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Section, TextArea } from "@/components/studio/controls";
import { packToMarkdown } from "@/lib/engine/markdown";
import { FORMAT_OPTIONS, packName, type ContentPack, type FormatId } from "@/lib/engine/schema";
import { packToCarousel } from "@/lib/engine/to-carousel";
import { hasBlockingIssue, validatePack, withFreshQa, type QaIssue } from "@/lib/engine/validate";
import { loadAssets } from "@/lib/studio/draw";
import { FORMATS } from "@/lib/studio/formats";
import { renderSlide, slidePhotos } from "@/lib/studio/templates/carousel";
import { brandPath, currentScope, studioKey } from "@/lib/studio/scope";

interface Saved {
  id: string;
  idea: string;
  notes: string;
  pack: ContentPack;
  /** Deterministic preflight captured when the pack was generated; revalidated on load/open. */
  qa?: QaIssue[];
  createdAt: string;
  sample?: boolean;
}

// Ideas are kept in this browser, per brand (see lib/studio/scope.ts).
const STORE = () => studioKey("ideas");
const FORMATS_STORE = () => studioKey("idea-formats");
const DEFAULT_FORMATS: FormatId[] = ["carousel"];
const MAX_SAVED = 30;
function loadSaved(): Saved[] {
  try {
    const raw = localStorage.getItem(STORE());
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Older saves predate QA. Revalidate each entry so one bad record cannot hide the history.
    const entries = parsed.filter((entry): entry is Saved => {
      if (!entry || typeof entry !== "object") return false;
      const e = entry as Partial<Saved>;
      return (
        typeof e.id === "string" &&
        typeof e.idea === "string" &&
        typeof e.createdAt === "string" &&
        Boolean(e.pack) &&
        typeof e.pack === "object" &&
        !Array.isArray(e.pack)
      );
    });
    return withFreshQa(entries);
  } catch {
    return [];
  }
}

export function IdeaEngine() {
  const router = useRouter();
  const [saved, setSaved] = useState<Saved[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [idea, setIdea] = useState("");
  const [notes, setNotes] = useState("");
  const [formats, setFormats] = useState<FormatId[]>(DEFAULT_FORMATS);
  const [busy, setBusy] = useState(false);
  const [chars, setChars] = useState(0);
  const [error, setError] = useState("");
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    const s = loadSaved();
    setSaved(s);
    setActiveId(s[0]?.id ?? null);
    try {
      const f = JSON.parse(localStorage.getItem(FORMATS_STORE()) ?? "null") as FormatId[] | null;
      const valid = f?.filter((id) => FORMAT_OPTIONS.some((o) => o.id === id));
      if (valid?.length) setFormats(valid);
    } catch {}
  }, []);

  const toggleFormat = (id: FormatId) => {
    const next = formats.includes(id) ? formats.filter((f) => f !== id) : FORMAT_OPTIONS.map((o) => o.id).filter((f) => f === id || formats.includes(f));
    setFormats(next);
    try {
      localStorage.setItem(FORMATS_STORE(), JSON.stringify(next));
    } catch {}
  };

  const persist = (next: Saved[]) => {
    setSaved(next);
    try {
      localStorage.setItem(STORE(), JSON.stringify(next.slice(0, MAX_SAVED)));
    } catch {}
  };

  const active = saved.find((s) => s.id === activeId) ?? null;

  async function generate() {
    setError("");
    setBusy(true);
    setChars(0);
    abort.current = new AbortController();
    try {
      const res = await fetch(`/api/brands/${currentScope().id}/ideas`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idea, notes: notes || undefined, formats }),
        signal: abort.current.signal,
      });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error ?? `Request failed (${res.status})`);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let pack: ContentPack | null = null;
      let qa: QaIssue[] | undefined;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const msg = JSON.parse(line);
          if (msg.type === "progress") setChars(msg.chars);
          else if (msg.type === "done") {
            pack = msg.pack;
            qa = msg.qa;
          } else if (msg.type === "error") throw new Error(msg.message);
        }
      }
      if (!pack) throw new Error("The connection closed before the idea finished. Try again.");
      const entry: Saved = { id: crypto.randomUUID(), idea, notes, pack, qa, createdAt: new Date().toISOString() };
      persist([entry, ...saved]);
      setActiveId(entry.id);
      setIdea("");
      setNotes("");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      setBusy(false);
      abort.current = null;
    }
  }

  function remove(id: string) {
    const next = saved.filter((s) => s.id !== id);
    persist(next);
    if (activeId === id) setActiveId(next[0]?.id ?? null);
  }

  function openInStudio(entry: Saved) {
    const qa = validatePack(entry.pack);
    if (hasBlockingIssue(qa)) {
      setError("This pack has preflight errors. Regenerate it before opening the Carousel studio.");
      return;
    }
    if (!confirm("Open this in the Carousel studio? It replaces the carousel you're working on there.")) return;
    try {
      localStorage.setItem(studioKey("carousel"), JSON.stringify(packToCarousel(entry.pack)));
    } catch {}
    router.push(brandPath("/carousel"));
  }

  return (
    <div className="max-w-7xl">
      <h1 className="display text-3xl md:text-4xl">Idea engine</h1>
      <p className="mt-2 max-w-2xl text-[0.92rem] text-ink/70">
        Drop in a rough idea. You get hooks and the formats you pick, written in {currentScope().handle.replace(/^@/, "") || "the brand"}’s voice from its Brand kit. Edit the kit and the next idea picks up the change.
      </p>

      <div className="mt-8 grid gap-8 xl:grid-cols-[380px_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <Section title="New idea">
            <TextArea label="The idea" value={idea} onChange={setIdea} rows={4} placeholder="The three questions customers ask before they buy, answered" />
            <div className="space-y-2" role="group" aria-labelledby="idea-formats">
              <p id="idea-formats" className="text-[0.8rem] font-medium text-ink/80">
                What to make
              </p>
              <div className="flex flex-wrap gap-2">
                {FORMAT_OPTIONS.map((o) => {
                  const on = formats.includes(o.id);
                  return (
                    <button
                      key={o.id}
                      type="button"
                      aria-pressed={on}
                      title={o.hint}
                      onClick={() => toggleFormat(o.id)}
                      className={`rounded-full px-3.5 py-1.5 text-[0.8rem] font-medium ring-1 transition-colors ${on ? "bg-ink text-linen ring-ink" : "bg-white text-ink/75 ring-rule hover:text-ink"}`}
                    >
                      {o.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[0.72rem] text-stone">{formats.length ? (formats.includes("carousel") || formats.includes("reel") ? "Instagram formats come with a caption and hashtags." : " ") : "Pick at least one."}</p>
            </div>
            <TextArea
              label="Details only you know (optional)"
              value={notes}
              onChange={setNotes}
              rows={4}
              hint="Facts, numbers, names, what happened. Anything the engine needs but doesn't have comes back as [placeholders] to fill in."
            />
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn btn-gloss btn-sm" disabled={busy || idea.trim().length < 3 || formats.length === 0} onClick={generate}>
                {busy ? "Writing…" : "Generate"}
              </button>
              {busy && (
                <button type="button" className="text-[0.78rem] text-stone underline underline-offset-4" onClick={() => abort.current?.abort()}>
                  Cancel
                </button>
              )}
            </div>
            {busy && (
              <p className="text-[0.78rem] text-stone" aria-live="polite">
                {chars ? `Writing… ${chars.toLocaleString()} characters so far.` : "Thinking it through. This usually takes 30–90 seconds."}
              </p>
            )}
            {error && (
              <p className="text-[0.82rem] text-alert" role="alert">
                {error}
              </p>
            )}
          </Section>

          <div>
            <p className="px-1 text-[0.8rem] font-medium text-ink/80">Saved in this browser</p>
            <ul className="mt-2 divide-y divide-rule overflow-hidden rounded-2xl bg-white/70 ring-1 ring-white">
              {saved.length === 0 && <li className="px-4 py-3 text-[0.85rem] text-stone">Nothing yet.</li>}
              {saved.map((s) => (
                <li key={s.id} className={`flex items-start gap-2 px-4 py-3 ${s.id === activeId ? "bg-white" : ""}`}>
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setActiveId(s.id)} aria-current={s.id === activeId ? "true" : undefined}>
                    <span className="block truncate text-[0.88rem] font-medium text-ink">{packName(s.pack)}</span>
                    <span className="block truncate text-[0.75rem] text-stone">{s.sample ? "Sample" : new Date(s.createdAt).toLocaleDateString("en-CA", { month: "short", day: "numeric" })} · {s.idea}</span>
                  </button>
                  <button type="button" className="shrink-0 text-[0.72rem] text-stone hover:text-alert" onClick={() => remove(s.id)} aria-label={`Delete ${packName(s.pack)}`}>
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="min-w-0">{active ? <PackView entry={active} onOpen={() => openInStudio(active)} /> : <p className="text-[0.9rem] text-stone">Generate an idea to see it here.</p>}</div>
      </div>
    </div>
  );
}

function PackView({ entry, onOpen }: { entry: Saved; onOpen: () => void }) {
  const p = entry.pack;
  const [copied, setCopied] = useState("");
  const qa = validatePack(p);
  const blocked = hasBlockingIssue(qa);
  const copy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(""), 1600);
    } catch {}
  };
  const hashtags = (p.hashtags ?? []).map((h) => `#${h.replace(/^#/, "")}`).join(" ");
  const caption = p.caption ? `${p.caption}\n\n${hashtags}` : "";
  const extras = [p.youtube && "youtube", p.pinterest && "pinterest", p.newsletter && "newsletter"].filter(Boolean).length;
  const linkedin = p.linkedin ? `${p.linkedin.post}${p.linkedin.hashtags.length ? `

${p.linkedin.hashtags.map((h) => `#${h.replace(/^#/, "")}`).join(" ")}` : ""}` : "";

  return (
    <article className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow text-[0.62rem] text-bronze">{p.pillar.replace(/-/g, " ")}</p>
          <h2 className="display mt-1 text-2xl">{packName(p)}</h2>
          <p className="mt-1 max-w-2xl text-[0.88rem] text-ink/75">{p.angle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {p.carousel && (
            <button
              type="button"
              className="btn btn-gloss btn-sm"
              disabled={blocked}
              title={blocked ? "Resolve this pack's preflight errors before opening it in the Carousel studio." : undefined}
              onClick={onOpen}
            >
              Open in Carousel studio
            </button>
          )}
          <button type="button" className="btn btn-outline btn-sm" onClick={() => copy("all", packToMarkdown(entry.idea, p))}>
            {copied === "all" ? "Copied" : "Copy all"}
          </button>
          {blocked && p.carousel && (
            <span className="w-full text-[0.75rem] text-alert">
              Preflight errors block this pack from the Carousel studio. Regenerate the idea to resolve them.
            </span>
          )}
        </div>
      </div>

      {p.carousel && <SlidePreviews pack={p} />}

      {qa.length > 0 && (
        <Card title="Preflight checks">
          <ul className="space-y-2 text-[0.85rem]">
            {qa.map((issue, i) => (
              <li key={`${issue.path}-${i}`} className="flex gap-2.5">
                <span className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[0.65rem] font-medium uppercase tracking-wide ${issue.level === "error" ? "bg-alert/10 text-alert" : "bg-champagne/25 text-bronze"}`}>
                  {issue.level}
                </span>
                <span>
                  <span className="font-medium">{issue.path}</span> · {issue.message}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Hook options">
        <ol className="list-decimal space-y-1 pl-5 text-[0.9rem]">
          {p.hooks.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ol>
      </Card>

      {p.caption && (
        <Card title="Caption" action={<CopyBtn on={copied === "caption"} onClick={() => copy("caption", caption)} />}>
          <p className="whitespace-pre-line text-[0.9rem] leading-relaxed">{p.caption}</p>
          {hashtags && <p className="mt-3 text-[0.82rem] text-bronze">{hashtags}</p>}
        </Card>
      )}

      {p.reel && (
        <Card title={`Reel: ${p.reel.title}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[0.85rem]">
              <thead className="text-[0.72rem] uppercase tracking-wide text-stone">
                <tr>
                  <th className="py-1 pr-3 font-medium">Time</th>
                  <th className="py-1 pr-3 font-medium">On screen</th>
                  <th className="py-1 font-medium">Voiceover</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {p.reel.beats.map((b) => (
                  <tr key={b.seconds + b.onScreen} className="align-top">
                    <td className="whitespace-nowrap py-2 pr-3 text-stone">{b.seconds}</td>
                    <td className="py-2 pr-3">{b.onScreen}</td>
                    <td className="py-2">{b.voiceover || "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[0.8rem] text-stone">Audio: {p.reel.audioIdea}</p>
        </Card>
      )}

      {p.linkedin && (
        <Card title="LinkedIn" action={<CopyBtn on={copied === "linkedin"} onClick={() => copy("linkedin", linkedin)} />}>
          <p className="whitespace-pre-line text-[0.9rem] leading-relaxed">{linkedin}</p>
        </Card>
      )}

      {extras > 0 && (
        <div className={`grid gap-5 ${extras === 3 ? "md:grid-cols-3" : extras === 2 ? "md:grid-cols-2" : ""}`}>
          {p.youtube && (
            <Card title="YouTube">
              <p className="text-[0.9rem] font-medium">{p.youtube.title}</p>
              <p className="mt-2 text-[0.8rem] text-stone">Thumbnail: {p.youtube.thumbnailText}</p>
              {p.youtube.description && <p className="mt-2 whitespace-pre-line text-[0.82rem] text-ink/75">{p.youtube.description}</p>}
            </Card>
          )}
          {p.pinterest && (
            <Card title="Pinterest">
              <p className="text-[0.9rem] font-medium">{p.pinterest.title}</p>
              <p className="mt-2 text-[0.82rem] text-ink/75">{p.pinterest.description}</p>
            </Card>
          )}
          {p.newsletter && (
            <Card title="Newsletter">
              <p className="text-[0.9rem] font-medium">{p.newsletter.subject}</p>
              <p className="mt-2 text-[0.82rem] text-ink/75">{p.newsletter.blurb}</p>
            </Card>
          )}
        </div>
      )}

      <Card title="Check before posting">
        <ul className="space-y-2 text-[0.88rem]">
          {p.checkBeforePosting.map((c) => (
            <li key={c}>
              <label className="flex items-start gap-2.5">
                <input type="checkbox" className="mt-1 accent-champagne-lo" />
                <span>{c}</span>
              </label>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Design notes">
        <ul className="list-disc space-y-1 pl-5 text-[0.85rem] text-ink/80">
          {p.brandNotes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </Card>
    </article>
  );
}

/** The carousel drawn with the studio's own templates, as small previews with each slide's photo idea. */
function SlidePreviews({ pack }: { pack: ContentPack }) {
  const refs = useRef<(HTMLCanvasElement | null)[]>([]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const c = packToCarousel(pack);
      const a = await loadAssets(c.slides.flatMap((s) => slidePhotos(s, c))).catch(() => null);
      if (!a || cancelled) return;
      const f = FORMATS[c.format];
      const off = document.createElement("canvas");
      off.width = f.w;
      off.height = f.h;
      const ctx = off.getContext("2d")!;
      for (let i = 0; i < c.slides.length; i++) {
        if (cancelled) return;
        ctx.clearRect(0, 0, f.w, f.h);
        renderSlide(ctx, c, i, a);
        const t = refs.current[i];
        if (!t) continue;
        const w = Math.round(t.clientWidth * (window.devicePixelRatio || 1));
        t.width = w;
        t.height = Math.round((w * f.h) / f.w);
        const tctx = t.getContext("2d")!;
        tctx.imageSmoothingQuality = "high";
        tctx.drawImage(off, 0, 0, t.width, t.height);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pack]);

  return (
    <div>
      <ul className="no-scrollbar flex gap-3 overflow-x-auto pb-2">
        {(pack.carousel?.slides ?? []).map((s, i) => (
          <li key={i} className="w-[180px] shrink-0">
            <canvas ref={(el) => void (refs.current[i] = el)} className="block aspect-[4/5] w-full rounded-xl bg-taupe/50 shadow-card" aria-label={`Slide ${i + 1}: ${s.title}`} role="img" />
            {s.photoIdea && <p className="mt-1.5 text-[0.7rem] leading-snug text-stone">📷 {s.photoIdea}</p>}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[0.72rem] text-stone">Previews use a placeholder cover photo. Pick the real one in the Carousel studio.</p>
    </div>
  );
}

function Card({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-white/70 p-5 ring-1 ring-white">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-[0.8rem] font-semibold uppercase tracking-wide text-ink/80">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function CopyBtn({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button type="button" className="text-[0.75rem] text-bronze underline underline-offset-4" onClick={onClick}>
      {on ? "Copied" : "Copy"}
    </button>
  );
}
