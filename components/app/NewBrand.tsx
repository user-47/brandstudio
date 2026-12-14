"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

type Step = { kind: "step" | "warning"; label: string };

/** Onboarding form: sources in, live progress out, then on to the kit review. */
export function NewBrand() {
  const router = useRouter();
  const [website, setWebsite] = useState("");
  const [repo, setRepo] = useState("");
  const [token, setToken] = useState("");
  const [captions, setCaptions] = useState("");
  const [notes, setNotes] = useState("");
  const [steps, setSteps] = useState<Step[]>([]);
  const [chars, setChars] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const abort = useRef<AbortController | null>(null);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSteps([]);
    setChars(0);
    setBusy(true);
    abort.current = new AbortController();
    try {
      const res = await fetch("/api/brands", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ website: website || undefined, repo: repo || undefined, githubToken: token || undefined, captions: captions || undefined, notes: notes || undefined }),
        signal: abort.current.signal,
      });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error ?? `Request failed (${res.status})`);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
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
          if (msg.type === "step" || msg.type === "warning") setSteps((s) => [...s, { kind: msg.type, label: msg.label }]);
          else if (msg.type === "progress") setChars(msg.chars);
          else if (msg.type === "error") throw new Error(msg.message);
          else if (msg.type === "done") {
            router.push(`/b/${msg.id}/kit?new=1`);
            return;
          }
        }
      }
      throw new Error("The connection closed before the kit was finished. Try again.");
    } catch (err) {
      if ((err as Error).name !== "AbortError") setError((err as Error).message);
      setBusy(false);
    }
  }

  const field = "field";
  return (
    <form onSubmit={start} className="mt-8 space-y-6">
      <fieldset disabled={busy} className="space-y-6">
        <section className="space-y-4 rounded-sheet bg-white/70 p-6 ring-1 ring-rule">
          <h2 className="display text-lg">Sources</h2>
          <label className="block space-y-1.5">
            <span className="text-[0.85rem] font-medium">Website</span>
            <input className={field} value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="example.com" inputMode="url" autoComplete="off" />
            <span className="block text-[0.75rem] text-stone">Home page address. About 20 of the most telling pages are read (respecting robots.txt).</span>
          </label>
          <label className="block space-y-1.5">
            <span className="text-[0.85rem] font-medium">
              GitHub repo <span className="font-normal text-stone">(optional, recommended when there is one)</span>
            </span>
            <input className={field} value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="https://github.com/owner/website" autoComplete="off" />
            <span className="block text-[0.75rem] text-stone">Exact colours, fonts and the original logo files, plus any brand docs in the code. Leave the website empty to use the repo&rsquo;s homepage.</span>
          </label>
          {repo && (
            <label className="block space-y-1.5">
              <span className="text-[0.85rem] font-medium">
                GitHub token <span className="font-normal text-stone">(private repos only)</span>
              </span>
              <input className={field} type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" placeholder="github_pat_…" />
              <span className="block text-[0.75rem] text-stone">Fine-grained token with read-only Contents access to that one repo. Used once and not stored.</span>
            </label>
          )}
        </section>

        <section className="space-y-4 rounded-sheet bg-white/70 p-6 ring-1 ring-rule">
          <h2 className="display text-lg">
            Make the voice better <span className="text-[0.85rem] font-normal text-stone">(optional)</span>
          </h2>
          <label className="block space-y-1.5">
            <span className="text-[0.85rem] font-medium">Real captions</span>
            <textarea className={field} rows={6} value={captions} onChange={(e) => setCaptions(e.target.value)} placeholder={"Paste 5–15 captions they've posted, separated by a line with ---"} />
            <span className="block text-[0.75rem] text-stone">Websites sound more formal than social posts. Real captions teach the engine their social voice better than anything else.</span>
          </label>
          <label className="block space-y-1.5">
            <span className="text-[0.85rem] font-medium">Notes from the brand</span>
            <textarea className={field} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Never mention prices. Our founder is Ana. We say 'clients', not 'customers'." />
          </label>
        </section>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-gloss" disabled={busy || (!website.trim() && !repo.trim())}>
          {busy ? "Building the kit…" : "Build the brand kit"}
        </button>
        {busy && (
          <button type="button" className="text-sm text-stone underline underline-offset-4" onClick={() => abort.current?.abort()}>
            Cancel
          </button>
        )}
      </div>

      {(steps.length > 0 || busy) && (
        <ol className="space-y-2 rounded-sheet bg-espresso p-6 text-[0.88rem] text-white" aria-live="polite">
          {steps.map((s, i) => (
            <li key={i} className={`flex gap-3 ${s.kind === "warning" ? "text-champagne" : i === steps.length - 1 && busy ? "text-white" : "text-white/70"}`}>
              <span aria-hidden>{s.kind === "warning" ? "!" : i === steps.length - 1 && busy ? "→" : "✓"}</span>
              <span>{s.label}</span>
            </li>
          ))}
          {busy && chars > 0 && <li className="pl-6 text-white/70">{chars.toLocaleString()} characters written…</li>}
        </ol>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-alert/10 px-4 py-3 text-sm text-alert">
          {error}
        </p>
      )}
    </form>
  );
}
