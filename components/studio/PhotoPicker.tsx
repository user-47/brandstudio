"use client";

import { useEffect, useRef, useState } from "react";
import { Range, Toggle } from "@/components/studio/controls";
import type { Photo } from "@/lib/studio/draw";
import { useLibrary } from "@/components/studio/BrandContext";
import { HEIC_ACCEPT, heicToJpeg, isHeicFile } from "@/lib/studio/heic";
import { DEFAULT_CLIP, MAX_CLIP, videoDuration } from "@/lib/studio/video";

const secs = (v: number) => `${v.toFixed(1)} s`;

/**
 * Choose a photo from the library or upload a photo or video, then fine-tune zoom and position.
 * Videos get trim and sound controls; designs with one export as MP4. (`allowVideo={false}` for
 * the rare spot that must stay a still.)
 */
export function PhotoPicker({
  label,
  value,
  onChange,
  allowNone = false,
  allowVideo = true,
}: {
  label: string;
  value: Photo | null;
  onChange: (p: Photo | null) => void;
  allowNone?: boolean;
  allowVideo?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [converting, setConverting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const v = value?.video;

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    if (isHeicFile(file)) {
      setConverting(true);
      try {
        onChange({ src: URL.createObjectURL(await heicToJpeg(file)), x: 0.5, y: 0.5, zoom: 1 });
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setConverting(false);
      }
      return;
    }
    const src = URL.createObjectURL(file);
    if (!file.type.startsWith("video/")) return onChange({ src, x: 0.5, y: 0.5, zoom: 1 });
    try {
      const duration = await videoDuration(src);
      onChange({ src, x: 0.5, y: 0.5, zoom: 1, video: { start: 0, length: Math.min(duration, DEFAULT_CLIP), duration, sound: true } });
    } catch (err) {
      URL.revokeObjectURL(src);
      setError((err as Error).message);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-[0.8rem] font-medium text-ink/80">{label}</p>
      <div className="flex items-center gap-3">
        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-taupe/60 ring-1 ring-white">
          {value &&
            (v ? (
              <video src={`${value.src}#t=${v.start}`} muted playsInline preload="metadata" className="h-full w-full object-cover" aria-hidden />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- may be a local upload (blob: URL)
              <img src={value.src} alt="" className="h-full w-full object-cover" />
            ))}
          {v && <span className="absolute bottom-1 left-1 rounded bg-espresso/75 px-1 text-[0.6rem] font-medium text-white">Video</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen(true)}>
            Library
          </button>
          <button type="button" className="btn btn-outline btn-sm" disabled={converting} onClick={() => fileRef.current?.click()}>
            {converting ? "Converting…" : "Upload"}
          </button>
          {allowNone && value && (
            <button type="button" className="text-[0.78rem] text-stone underline underline-offset-4" onClick={() => onChange(null)}>
              Remove
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept={`image/jpeg,image/png,image/webp,${HEIC_ACCEPT}${allowVideo ? ",video/mp4,video/quicktime,video/webm" : ""}`}
            className="hidden"
            onChange={onFile}
          />
        </div>
      </div>
      {allowVideo && !value && <p className="text-[0.72rem] text-stone">Upload a photo (JPG, PNG or iPhone HEIC) or a video (MP4 or iPhone MOV).</p>}
      {converting && <p className="text-[0.72rem] text-stone" role="status">Converting the HEIC photo to JPG…</p>}
      {error && <p className="text-[0.75rem] text-alert">{error}</p>}
      {value && v && (
        <div className="space-y-3 rounded-xl bg-white/50 p-3 ring-1 ring-white">
          <div className="grid gap-3 sm:grid-cols-2">
            <Range
              label="Starts at"
              value={v.start}
              min={0}
              max={Math.max(0, v.duration - 1)}
              step={0.1}
              onChange={(start) => onChange({ ...value, video: { ...v, start, length: Math.min(v.length, v.duration - start) } })}
              format={secs}
            />
            <Range
              label="Length"
              value={v.length}
              min={Math.min(1, v.duration)}
              max={Math.min(MAX_CLIP, v.duration - v.start)}
              step={0.1}
              onChange={(length) => onChange({ ...value, video: { ...v, length } })}
              format={secs}
            />
          </div>
          <Toggle label="Keep the video's sound" checked={v.sound} onChange={(sound) => onChange({ ...value, video: { ...v, sound } })} />
          <p className="text-[0.72rem] text-stone">
            Uses {secs(v.start)} to {secs(v.start + v.length)} of {secs(v.duration)}. This slide downloads as an MP4. Uploaded videos stay on this device and are cleared when you reload.
          </p>
        </div>
      )}
      {value && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Range label="Zoom" value={value.zoom} min={1} max={2.5} step={0.01} onChange={(zoom) => onChange({ ...value, zoom })} format={(v) => `${v.toFixed(2)}×`} />
          <Range label="Left ↔ right" value={value.x} min={0} max={1} step={0.01} onChange={(x) => onChange({ ...value, x })} format={(v) => `${Math.round(v * 100)}%`} />
          <Range label="Up ↕ down" value={value.y} min={0} max={1} step={0.01} onChange={(y) => onChange({ ...value, y })} format={(v) => `${Math.round(v * 100)}%`} />
        </div>
      )}
      {open && (
        <LibraryDialog
          onClose={() => setOpen(false)}
          onPick={(src) => {
            onChange({ src, x: 0.5, y: 0.5, zoom: 1 });
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

export function LibraryDialog({ onClose, onPick }: { onClose: () => void; onPick: (src: string) => void }) {
  const [shape, setShape] = useState<"all" | "landscape" | "portrait">("all");
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);

  const library = useLibrary();
  const photos = library.filter((p) => shape === "all" || (shape === "landscape" ? p.width > p.height : p.height >= p.width));

  return (
    <dialog ref={ref} onClose={onClose} className="m-auto max-h-[86vh] w-[min(960px,94vw)] overflow-hidden rounded-3xl bg-linen p-0 text-ink shadow-2xl backdrop:bg-espresso/60 backdrop:backdrop-blur-sm">
      <div className="flex items-center justify-between gap-4 border-b border-rule px-6 py-4">
        <p className="display text-xl">Photo library</p>
        <div className="flex items-center gap-2">
          {(["all", "landscape", "portrait"] as const).map((s) => (
            <button key={s} type="button" onClick={() => setShape(s)} className={`rounded-full px-3 py-1 text-[0.78rem] capitalize ${shape === s ? "bg-ink text-linen" : "text-ink/70 hover:bg-taupe/50"}`}>
              {s}
            </button>
          ))}
          <button type="button" onClick={onClose} className="ml-2 grid h-9 w-9 place-items-center rounded-full hover:bg-taupe/50" aria-label="Close">
            ×
          </button>
        </div>
      </div>
      <ul className="grid max-h-[70vh] grid-cols-3 gap-2 overflow-y-auto p-4 sm:grid-cols-4 md:grid-cols-6">
        {photos.map((p) => (
          <li key={p.src}>
            <button type="button" onClick={() => onPick(p.src)} className="group relative block aspect-square w-full overflow-hidden rounded-xl ring-champagne focus-visible:ring-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- brand files are private, so they skip the image optimiser */}
              <img src={p.src} alt={p.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
            </button>
          </li>
        ))}
      </ul>
      {!photos.length && <p className="p-8 text-center text-sm text-ink/70">No photos yet. Add some on the Media library page.</p>}
    </dialog>
  );
}
