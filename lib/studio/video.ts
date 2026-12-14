import { loadAssets, mediaKey, type Assets, type Photo } from "./draw";
import type { Format } from "./formats";

/**
 * Video backgrounds, rendered entirely in the browser (WebCodecs, via Mediabunny): every frame
 * of the trimmed clip is drawn as the slide's background, the slide's text is drawn over it, and
 * the result is encoded as an H.264 MP4. Nothing is uploaded.
 */

export const MAX_CLIP = 60;
export const DEFAULT_CLIP = 15;
const FPS = 30;
/** Frames are scaled to this long edge before the template crops them: enough for a 1080-wide slide at 2× zoom. */
const FRAME_EDGE = 2160;

/** Reads an uploaded video's length, so the trim controls know their range. */
export function videoDuration(src: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.onloadedmetadata = () => {
      const d = v.duration;
      v.removeAttribute("src");
      v.load();
      if (Number.isFinite(d) && d > 0) resolve(d);
      else reject(new Error("Couldn't read that video's length."));
    };
    v.onerror = () => reject(new Error("Couldn't open that video in this browser. Try an MP4, or use Safari or Chrome."));
    v.src = src;
  });
}

export interface VideoResult {
  blob: Blob;
  /** Things worth telling the person, e.g. that the sound couldn't be kept. */
  notes: string[];
}

/** Long edge for extra (non-main) clips: insets and option tiles never need more. */
const EXTRA_EDGE = 1440;

/**
 * Renders a design that contains one or more videos as an MP4.
 * The first clip is the main one: it sets the length and supplies the sound (if kept). Any others
 * (an inset, the This-or-that options…) play alongside it, looping if they're shorter.
 * `render` draws the whole design; each video's asset key is pointed at its current frame in turn.
 */
export async function renderVideo(
  f: Format,
  render: (ctx: CanvasRenderingContext2D, f: Format, a: Assets) => unknown,
  photos: (string | null | undefined)[],
  clips: Photo | Photo[],
  onProgress?: (p: number) => void,
): Promise<VideoResult> {
  const list = (Array.isArray(clips) ? clips : [clips]).filter((c) => c.video);
  const clip = list[0];
  const v = clip?.video;
  if (!clip || !v) throw new Error("This design has no video.");
  if (typeof VideoEncoder === "undefined") throw new Error("This browser can't make videos. Use a recent Chrome, Edge or Safari.");

  // Loaded on first export only: keeps it out of every studio page's bundle and server render.
  const { ALL_FORMATS, BlobSource, BufferTarget, CanvasSink, Conversion, Input, Mp4OutputFormat, Output, QUALITY_HIGH } = await import("mediabunny");
  const a = await loadAssets(photos);
  const file = await fetch(clip.src).then((r) => r.blob());
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });

  const frame = document.createElement("canvas");
  const fctx = frame.getContext("2d")!;
  const out = document.createElement("canvas");
  out.width = f.w;
  out.height = f.h;
  const ctx = out.getContext("2d")!;
  const images = new Map(a.images);
  images.set(mediaKey(clip), frame);
  const assets: Assets = { ...a, images };

  const start = Math.max(0, Math.min(v.start, v.duration - 0.1));
  const end = Math.min(v.duration, start + Math.min(v.length, MAX_CLIP));

  // Extra clips: decoded at the time each output frame needs, looping within their own trim.
  const mainKey = mediaKey(clip);
  const extraInputs: InstanceType<typeof Input>[] = [];
  const extras: { key: string; frames: AsyncIterator<{ canvas: HTMLCanvasElement | OffscreenCanvas } | null> }[] = [];
  const frameCount = Math.ceil((end - start) * FPS) + 2;
  for (const c of list.slice(1)) {
    const key = mediaKey(c);
    if (key === mainKey || extras.some((e) => e.key === key) || !c.video) continue;
    const ev = c.video;
    const input = new Input({ source: new BlobSource(await fetch(c.src).then((r) => r.blob())), formats: ALL_FORMATS });
    extraInputs.push(input);
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) throw new Error("This browser can't read one of the videos (often iPhone HEVC in Firefox). Try Safari or Chrome.");
    const scale = Math.min(1, EXTRA_EDGE / Math.max(track.displayWidth, track.displayHeight));
    const sink = new CanvasSink(track, { width: Math.round(track.displayWidth * scale), poolSize: 3 });
    const len = Math.max(0.1, Math.min(ev.length, ev.duration - ev.start));
    const times = Array.from({ length: frameCount }, (_, i) => ev.start + ((i / FPS) % len));
    extras.push({ key, frames: sink.canvasesAtTimestamps(times)[Symbol.asyncIterator]() });
  }

  try {
    const conversion = await Conversion.init({
      input,
      output,
      trim: { start, end },
      showWarnings: false,
      video: {
        codec: "avc",
        frameRate: FPS,
        quality: QUALITY_HIGH,
        forceTranscode: true,
        processedWidth: f.w,
        processedHeight: f.h,
        process: async (sample) => {
          for (const e of extras) {
            const next = await e.frames.next();
            if (!next.done && next.value) images.set(e.key, next.value.canvas as HTMLCanvasElement);
          }
          const s = Math.min(1, FRAME_EDGE / Math.max(sample.displayWidth, sample.displayHeight));
          const w = Math.round(sample.displayWidth * s);
          const h = Math.round(sample.displayHeight * s);
          if (frame.width !== w || frame.height !== h) {
            frame.width = w;
            frame.height = h;
          }
          sample.draw(fctx, 0, 0, w, h); // applies the phone's rotation
          ctx.clearRect(0, 0, f.w, f.h);
          render(ctx, f, assets);
          return out; // Mediabunny copies it straight away, keeping the source frame's timing
        },
      },
      audio: v.sound ? { codec: "aac", quality: QUALITY_HIGH } : { discard: true },
    });

    if (!conversion.isValid) {
      const why = conversion.discardedTracks.find((t) => t.track.isVideoTrack())?.reason;
      throw new Error(
        why === "undecodable_source_codec" || why === "unknown_source_codec"
          ? "This browser can't read this video's format (often iPhone HEVC in Firefox). Try Safari or Chrome, or export the clip as MP4 first."
          : "This browser can't encode MP4 video. Use a recent Chrome, Edge or Safari.",
      );
    }
    const notes: string[] = [];
    const audioDropped = conversion.discardedTracks.find((t) => t.track.isAudioTrack() && t.reason !== "discarded_by_user");
    if (v.sound && audioDropped) notes.push("This browser couldn't keep the sound, so the video is silent. Safari or Chrome can keep it.");

    conversion.onProgress = (p) => onProgress?.(p);
    await conversion.execute();
    const buffer = output.target.buffer;
    if (!buffer) throw new Error("Video export failed.");
    return { blob: new Blob([buffer], { type: "video/mp4" }), notes };
  } finally {
    input.dispose();
    extraInputs.forEach((i) => i.dispose());
  }
}
