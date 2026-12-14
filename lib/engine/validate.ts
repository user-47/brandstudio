import { ContentPackSchema, type ContentPack } from "./schema";

export type QaLevel = "error" | "warning";

export interface QaIssue {
  level: QaLevel;
  /** Dot/bracket path into the pack, e.g. carousel.slides[0].title. */
  path: string;
  message: string;
}

const text = (v: unknown) => (typeof v === "string" ? v : "");
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);
const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);

const LAYOUTS_FOR_KIND: Record<"cover" | "text" | "question" | "end", readonly string[]> = {
  cover: ["photo-cover", "type-cover", "framed-cover"],
  text: ["standard", "number", "quote", "stat", "split", "checklist", "plans"],
  question: ["standard"],
  end: ["standard"],
};

function maxLength(issues: QaIssue[], path: string, value: string, max: number, label: string) {
  if ([...value].length > max) {
    issues.push({ level: "error", path, message: `${label} is ${[...value].length} characters; the studio limit is ${max}.` });
  }
}

function placeholders(issues: QaIssue[], path: string, value: string) {
  const found = value.match(/\[[^\]\n]{2,}\]/g);
  if (found) {
    issues.push({
      level: "warning",
      path,
      message: `Unresolved placeholder${found.length > 1 ? "s" : ""}: ${found.join(", ")}. Replace ${found.length > 1 ? "them" : "it"} before posting.`,
    });
  }
}

function textChecks(issues: QaIssue[], path: string, value: string) {
  placeholders(issues, path, value);
}

/**
 * Deterministic preflight for a generated content pack. These are the same hard limits the
 * prompt asks for; the model does not get to grade its own homework.
 */
export function validatePack(pack: ContentPack): QaIssue[] {
  const issues: QaIssue[] = [];
  const slides = pack.carousel?.slides;

  if (slides) {
    if (slides.length < 4 || slides.length > 10) {
      issues.push({ level: "error", path: "carousel.slides", message: `A carousel needs 4–10 slides; this one has ${slides.length}.` });
    }
    if (slides[0]?.kind !== "cover") {
      issues.push({ level: "error", path: "carousel.slides[0].kind", message: "The first slide must be the cover." });
    }
    if (slides.length > 0 && slides[slides.length - 1]?.kind !== "end") {
      issues.push({ level: "error", path: `carousel.slides[${slides.length - 1}].kind`, message: "The last slide must be the end/CTA slide." });
    }

    slides.forEach((slide, i) => {
      const p = `carousel.slides[${i}]`;
      const allowedLayouts = LAYOUTS_FOR_KIND[slide.kind];
      if (slide.layout && !allowedLayouts.includes(slide.layout)) {
        issues.push({
          level: "error",
          path: `${p}.layout`,
          message: `Layout "${slide.layout}" is not valid for a ${slide.kind} slide.`,
        });
      }
      const eyebrow = text(slide.eyebrow);
      const title = text(slide.title);
      const body = text(slide.body);
      const cta = text(slide.cta);
      maxLength(issues, `${p}.eyebrow`, eyebrow, 24, "Eyebrow");
      textChecks(issues, `${p}.eyebrow`, eyebrow);
      textChecks(issues, `${p}.title`, title);
      textChecks(issues, `${p}.body`, body);

      if (slide.kind === "cover") {
        maxLength(issues, `${p}.title`, title, 40, "Cover title");
        maxLength(issues, `${p}.body`, body, 30, "Cover subtitle");
        if (words(title).length < 2 || words(title).length > 5) {
          issues.push({ level: "warning", path: `${p}.title`, message: "Cover titles work best at 2–5 words." });
        }
        if (slide.layout === "photo-cover" && !text(slide.photoIdea).trim()) {
          issues.push({ level: "warning", path: `${p}.photoIdea`, message: "A photo cover needs a photo idea or a real photo from the library." });
        }
      } else if (slide.kind === "text") {
        maxLength(issues, `${p}.title`, title, 60, "Slide heading");
        maxLength(issues, `${p}.body`, body, 220, "Slide body");
        if (slide.layout === "number" && !/\d/.test(eyebrow)) {
          issues.push({ level: "warning", path: `${p}.eyebrow`, message: "A number layout needs a number in the eyebrow (for example, ‘Tip 03’)." });
        }
        if (slide.layout === "stat" && !/\d/.test(title) && !/\[[^\]\n]{2,}\]/.test(title)) {
          issues.push({ level: "warning", path: `${p}.title`, message: "A stat layout needs a real figure, or a clearly marked placeholder." });
        }
        if (slide.layout === "checklist" && (lines(body).length < 3 || lines(body).length > 6)) {
          issues.push({ level: "warning", path: `${p}.body`, message: "A checklist works best with 3–6 short rows." });
        }
        if (slide.layout === "plans" && (lines(body).length < 2 || lines(body).length > 4)) {
          issues.push({ level: "warning", path: `${p}.body`, message: "A plans layout needs 2–4 options, with the recommended one last." });
        }
        if (slide.layout === "quote" && !body) {
          issues.push({ level: "warning", path: `${p}.body`, message: "A quote slide needs a real attribution." });
        }
        if (slide.layout === "split" && !text(slide.photoIdea).trim()) {
          issues.push({ level: "warning", path: `${p}.photoIdea`, message: "A split layout needs a photo idea or a library photo." });
        }
      } else if (slide.kind === "question") {
        maxLength(issues, `${p}.title`, title, 90, "Question");
        maxLength(issues, `${p}.body`, body, 220, "Answer");
        if (!body) issues.push({ level: "error", path: `${p}.body`, message: "The answer is empty." });
      } else if (slide.kind === "end") {
        maxLength(issues, `${p}.title`, title, 30, "End headline");
        maxLength(issues, `${p}.body`, body, 120, "End body");
        maxLength(issues, `${p}.cta`, cta, 18, "CTA");
        if (!cta) issues.push({ level: "warning", path: `${p}.cta`, message: "The end slide has no CTA." });
      }
    });
  }

  if (pack.caption !== undefined) {
    maxLength(issues, "caption", pack.caption, 2200, "Caption");
    textChecks(issues, "caption", pack.caption);
    const count = words(pack.caption).length;
    if (count < 80 || count > 180) {
      issues.push({ level: "warning", path: "caption", message: `Caption is ${count} words; the brand guideline is 80–180.` });
    }
  }
  if (pack.hashtags) {
    if (pack.hashtags.length < 5 || pack.hashtags.length > 10) {
      issues.push({ level: "warning", path: "hashtags", message: `The brief asks for 5–10 hashtags; this pack has ${pack.hashtags.length}.` });
    }
    if (pack.hashtags.some((h) => h.includes("#"))) {
      issues.push({ level: "warning", path: "hashtags", message: "Store hashtags without the # sign; the studio adds it." });
    }
  }
  if (pack.linkedin?.hashtags && pack.linkedin.hashtags.length > 3) {
    issues.push({ level: "warning", path: "linkedin.hashtags", message: "LinkedIn allows at most 3 hashtags in this brand's rules." });
  }
  if (pack.youtube) {
    textChecks(issues, "youtube.title", pack.youtube.title);
    if (pack.youtube.title.length > 100) {
      issues.push({ level: "warning", path: "youtube.title", message: "YouTube titles should stay under 100 characters." });
    }
  }
  return issues;
}

/**
 * Revalidates saved packs one entry at a time. A malformed entry is skipped instead of hiding
 * the rest of the history, and missing or stale cached QA is never treated as clean.
 */
export function withFreshQa<T extends { pack: ContentPack; qa?: QaIssue[] }>(entries: T[]): T[] {
  const out: T[] = [];
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    const pack = (entry as { pack?: unknown }).pack;
    if (!pack || typeof pack !== "object" || Array.isArray(pack)) continue;
    try {
      const parsed = ContentPackSchema.safeParse(pack);
      if (!parsed.success) continue;
      out.push({ ...entry, qa: validatePack(parsed.data) });
    } catch {
      // Keep the remaining saved history usable.
    }
  }
  return out;
}

export const hasBlockingIssue = (issues: QaIssue[]) => issues.some((i) => i.level === "error");
