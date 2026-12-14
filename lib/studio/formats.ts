export type FormatId = "youtube" | "post" | "square" | "story" | "pin";

export interface Format {
  id: FormatId;
  label: string;
  w: number;
  h: number;
  /** Space kept free at the bottom for carousel slide numbers. */
  insetBottom?: number;
}

export const FORMATS: Record<FormatId, Format> = {
  youtube: { id: "youtube", label: "YouTube", w: 1280, h: 720 },
  post: { id: "post", label: "Instagram post", w: 1080, h: 1350 },
  square: { id: "square", label: "Square", w: 1080, h: 1080 },
  story: { id: "story", label: "Story / Reel", w: 1080, h: 1920 },
  pin: { id: "pin", label: "Pinterest", w: 1000, h: 1500 },
};

/** Areas each platform covers with its own UI, as fractions of the canvas. Shown in previews, never exported. */
export const SAFE_ZONES: Partial<Record<FormatId, { x: number; y: number; w: number; h: number; label: string }[]>> = {
  youtube: [{ x: 1 - 150 / 1280, y: 1 - 62 / 720, w: 130 / 1280, h: 44 / 720, label: "Duration" }],
  story: [
    { x: 0, y: 0, w: 1, h: 250 / 1920, label: "Profile & close" },
    { x: 0, y: 1 - 340 / 1920, w: 1, h: 340 / 1920, label: "Caption & reply" },
  ],
};

/** Vertical space templates should keep text inside, in pixels. */
export function safeBand(f: Format) {
  const inset = f.insetBottom ?? 0;
  if (f.id === "story") return { top: 260, bottom: f.h - 360 - inset };
  const pad = Math.round(Math.min(f.w, f.h) * 0.075);
  return { top: pad, bottom: f.h - pad - inset };
}

/** Size of the "tiny preview" — how big it really appears in a feed. */
export const FEED_SIZE: Record<FormatId, { w: number; label: string }> = {
  youtube: { w: 168, label: "YouTube on a phone" },
  post: { w: 130, label: "Profile grid" },
  square: { w: 130, label: "Profile grid" },
  story: { w: 110, label: "Reels grid" },
  pin: { w: 150, label: "Pinterest feed" },
};
