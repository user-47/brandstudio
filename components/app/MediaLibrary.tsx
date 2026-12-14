"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useBrand } from "@/components/studio/BrandContext";

/** The brand's photos: found on its site during onboarding, plus uploads. */
export function MediaLibrary() {
  const { brand, media, refreshMedia } = useBrand();
  const [shape, setShape] = useState<"all" | "landscape" | "portrait">("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const photos = media.filter((p) => shape === "all" || (shape === "landscape" ? p.width > p.height : p.height >= p.width));

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setError("");
    const form = new FormData();
    form.set("kind", "media");
    for (const f of Array.from(files)) form.append("file", f);
    const r = await fetch(`/api/brands/${brand.id}/upload`, { method: "POST", body: form });
    if (!r.ok) setError((await r.json().catch(() => ({}))).error ?? "Upload failed.");
    await refreshMedia();
    setBusy(false);
    if (input.current) input.current.value = "";
  }

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-3xl md:text-4xl">Media library</h1>
          <p className="mt-2 max-w-xl text-ink/70">{media.length} photos. Real photos make on-brand posts: add the brand&rsquo;s own shoots here and they show up in every photo picker.</p>
        </div>
        <div className="flex items-center gap-2">
          {(["all", "landscape", "portrait"] as const).map((s) => (
            <button key={s} type="button" onClick={() => setShape(s)} className={`rounded-full px-3 py-1 text-[0.8rem] capitalize ${shape === s ? "bg-ink text-linen" : "text-ink/70 hover:bg-taupe/50"}`}>
              {s}
            </button>
          ))}
          <label className={`btn btn-gloss btn-sm ml-2 cursor-pointer ${busy ? "opacity-60" : ""}`}>
            {busy ? "Uploading…" : "Upload photos"}
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" disabled={busy} onChange={(e) => upload(e.target.files)} />
          </label>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-4 text-sm text-alert">
          {error}
        </p>
      )}
      <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {photos.map((p) => (
          <li key={p.src} className="group relative aspect-square overflow-hidden rounded-xl bg-taupe/40">
            {/* eslint-disable-next-line @next/next/no-img-element -- private brand file */}
            <img src={p.src} alt={p.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-espresso/80 to-transparent p-2 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
              <span className="truncate text-[0.7rem] text-white/90">
                {p.width}×{p.height}
              </span>
              <Link href={`/b/${brand.id}/thumbnails?photo=${encodeURIComponent(p.src)}`} className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[0.7rem] font-medium text-ink">
                Use
              </Link>
            </div>
          </li>
        ))}
      </ul>
      {!photos.length && <p className="mt-8 text-sm text-ink/70">No photos yet.</p>}
    </div>
  );
}
