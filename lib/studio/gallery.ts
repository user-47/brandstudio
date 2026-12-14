import { type Assets, type Photo } from "./draw";
import { FORMATS, type Format } from "./formats";
import { carouselDefaults, newId, renderSlide, slidePhotos, type CarouselDraft, type Slide } from "./templates/carousel";
import { giveawayDefaults } from "./templates/giveaway";
import { questionDefaults } from "./templates/question";
import { endDefaults, photoDefaults, textDefaults } from "./templates/slides";
import { renderThumbnail, thumbnailDefaults, type ThumbnailDraft } from "./templates/thumbnail";
import type { Block, CustomLayout } from "./custom";

const blk = (b: Partial<Block> & Pick<Block, "role" | "x" | "y" | "w" | "h">): Block => ({ align: "left", valign: "top", size: "m", emphasis: "normal", fill: "none", shape: "rect", photo: 0, rotate: 0, caps: false, ...b });

/** Sample custom layouts (lib/studio/custom.ts), standing in for ones made from uploaded designs. */
const SAMPLE_LAYOUTS: CustomLayout[] = [
  {
    id: "sample-collage",
    name: "Tilted photo trio",
    createdAt: "",
    spec: {
      name: "Tilted photo trio",
      orientation: "portrait",
      background: "light",
      blocks: [
        blk({ role: "photo", x: 8, y: 9, w: 46, h: 34, photo: 1, rotate: -5 }),
        blk({ role: "photo", x: 48, y: 15, w: 44, h: 30, photo: 2, rotate: 4 }),
        blk({ role: "photo", x: 20, y: 40, w: 50, h: 26, photo: 3, rotate: -2 }),
        blk({ role: "eyebrow", x: 8, y: 70, w: 60, h: 4, size: "s" }),
        blk({ role: "title", x: 8, y: 75, w: 84, h: 12, size: "xl" }),
      ],
    },
  },
  {
    id: "sample-bar",
    name: "Big type, accent bar",
    createdAt: "",
    spec: {
      name: "Big type, accent bar",
      orientation: "portrait",
      background: "dark",
      blocks: [
        blk({ role: "shape", x: 0, y: 64, w: 100, h: 36, fill: "accent" }),
        blk({ role: "eyebrow", x: 8, y: 9, w: 60, h: 4, size: "s" }),
        blk({ role: "title", x: 8, y: 15, w: 84, h: 30, size: "xxl", caps: true }),
        blk({ role: "body", x: 8, y: 47, w: 70, h: 12, size: "m" }),
        blk({ role: "list", x: 8, y: 68, w: 84, h: 20, size: "s" }),
        blk({ role: "handle", x: 8, y: 90, w: 40, h: 3, size: "xs" }),
      ],
    },
  },
];

/**
 * The design gallery's specimens: one of every slide kind, layout variant and thumbnail layout,
 * with fixed sample words, so every design style can be checked side by side (dev only, see
 * app/b/[brand]/gallery). Ids are stable so renders can be compared before and after a change.
 * When you add a variant, add a specimen for it here.
 */
export interface Specimen {
  id: string;
  label: string;
  format: Format;
  /** Media keys the specimen needs loaded. */
  photos: (string | undefined)[];
  draw: (ctx: CanvasRenderingContext2D, a: Assets) => string[];
}

export function specimens(photos: (Photo | null)[], handle: string): Specimen[] {
  const p = (i: number) => photos[i % Math.max(1, photos.length)] ?? null;
  const slides: { id: string; label: string; slide: Slide }[] = [
    { id: "cover", label: "Cover", slide: { id: newId(), kind: "cover", d: { ...thumbnailDefaults, layout: "bottom", eyebrow: "Field guide", title: "Plan your week first", subtitle: "Five habits that stick", photo: p(0) } } },
    { id: "text-dark", label: "Text · dark", slide: { id: newId(), kind: "text", ownTheme: true, d: { ...textDefaults, theme: "dark", eyebrow: "Tip 01", heading: "Start with the one thing that matters", body: "Pick it the night before.\n- Write it down\n- Block the time\n- Protect it", inset: null } } },
    { id: "text-light", label: "Text · light + inset", slide: { id: newId(), kind: "text", ownTheme: true, d: { ...textDefaults, theme: "light", eyebrow: "Tip 02", heading: "Batch the small stuff", body: "Group email and calls into two windows a day.", inset: p(1) } } },
    { id: "text-number", label: "Text · big number", slide: { id: newId(), kind: "text", ownTheme: true, d: { ...textDefaults, theme: "dark", variant: "number", eyebrow: "Tip 03", heading: "Plan on paper first", body: "Ten minutes with a pen beats an hour in an app." } } },
    { id: "text-quote", label: "Text · quote", slide: { id: newId(), kind: "text", ownTheme: true, d: { ...textDefaults, theme: "light", variant: "quote", eyebrow: "", heading: "The week you plan is the week you get.", body: "Ana, co-founder" } } },
    { id: "text-stat", label: "Text · stat", slide: { id: newId(), kind: "text", ownTheme: true, d: { ...textDefaults, theme: "dark", variant: "stat", eyebrow: "The data", heading: "72%", body: "of people who plan on Sunday say their week feels calmer." } } },
    { id: "text-split", label: "Text · photo split", slide: { id: newId(), kind: "text", ownTheme: true, d: { ...textDefaults, theme: "light", variant: "split", eyebrow: "Step 2", heading: "Block the big rocks first", body: "Put the three priorities in your calendar before anything else.", inset: p(5) } } },
    { id: "text-checklist", label: "Text · checklist", slide: { id: newId(), kind: "text", ownTheme: true, d: { ...textDefaults, theme: "dark", variant: "checklist", eyebrow: "Sunday reset", heading: "Your 20-minute plan", body: "- Pick three priorities\n- Block time for each\n- Batch the small stuff\n- Leave one evening free" } } },
    { id: "text-plans", label: "Text · Plan A/B/C", slide: { id: newId(), kind: "text", ownTheme: true, d: { ...textDefaults, theme: "light", variant: "plans", eyebrow: "Your call", heading: "Sunday is gone. Now what?", body: "Plan A: skip planning this week\nPlan B: plan on Monday at lunch\nPlan C: ten minutes tonight, three priorities" } } },
    { id: "custom-collage", label: "Custom · photo trio", slide: { id: newId(), kind: "text", ownTheme: true, d: { ...textDefaults, variant: "custom", custom: SAMPLE_LAYOUTS[0], eyebrow: "Field notes", heading: "Three days, one bag", body: "", inset: p(0), photos: [p(1), p(2)] } } },
    { id: "custom-bar", label: "Custom · accent bar", slide: { id: newId(), kind: "text", ownTheme: true, d: { ...textDefaults, variant: "custom", custom: SAMPLE_LAYOUTS[1], eyebrow: "Sunday reset", heading: "Plan less", body: "- Pick three priorities\n- Block time for each\n- Leave one evening free" } } },
    { id: "poll", label: "Poll", slide: { id: newId(), kind: "question", ownTheme: true, d: { ...questionDefaults, theme: "light", variant: "poll", eyebrow: "Quick poll", question: "When do you plan your week?", options: ["Sunday night", "Monday morning", "I don't"] } } },
    { id: "thisorthat", label: "This or that", slide: { id: newId(), kind: "question", ownTheme: true, d: { ...questionDefaults, theme: "dark", variant: "thisorthat", eyebrow: "This or that", question: "", options: ["Paper", "App"], photoA: p(2), photoB: p(3) } } },
    { id: "answer", label: "Answer", slide: { id: newId(), kind: "question", ownTheme: true, d: { ...questionDefaults, theme: "light", variant: "answer", eyebrow: "You asked", question: "How long does planning take?", answer: "About twenty minutes on a Sunday. We list the week's three priorities, then block time for each before anything else goes in.", slide: "3/5" } } },
    { id: "ask", label: "Ask", slide: { id: newId(), kind: "question", ownTheme: true, d: { ...questionDefaults, theme: "dark", variant: "ask", eyebrow: "Ask us anything", question: "What would you like to know about planning your week?" } } },
    { id: "giveaway", label: "Giveaway", slide: { id: newId(), kind: "giveaway", ownTheme: true, d: { ...giveawayDefaults, theme: "photo", photo: p(4), deadline: "2027-01-15" } } },
    { id: "end", label: "End", slide: { id: newId(), kind: "end", ownTheme: true, d: { ...endDefaults, theme: "dark", headline: "Save this", body: `Follow ${handle} for more.`, cta: "Share it" } } },
    { id: "photo", label: "Photo", slide: { id: newId(), kind: "photo", d: { ...photoDefaults, photo: p(1), label: "Behind the scenes", caption: "How we set up a launch day" } } },
  ];
  // Each slide renders in its own two-slide carousel, so its slide number ("Swipe" on the cover,
  // "2 / 2" on the rest) doesn't change when specimens are added and renders stay comparable.
  const out: Specimen[] = slides.map((s, i) => {
    const at = i === 0 ? 0 : 1;
    const c: CarouselDraft = { ...carouselDefaults, theme: "dark", handle, slides: at === 0 ? [s.slide, slides[1].slide] : [slides[0].slide, s.slide], active: 0 };
    return { id: `slide-${s.id}`, label: s.label, format: FORMATS.post, photos: slidePhotos(s.slide, c), draw: (ctx, a) => renderSlide(ctx, c, at, a) };
  });

  const thumbs: { id: string; label: string; format: Format; d: ThumbnailDraft }[] = [
    { id: "yt-split", label: "YouTube · split light", format: FORMATS.youtube, d: { ...thumbnailDefaults, layout: "split", panel: "light", eyebrow: "New", title: "Our honest review", subtitle: "Six months in", photo: p(0) } },
    { id: "yt-left", label: "YouTube · left", format: FORMATS.youtube, d: { ...thumbnailDefaults, layout: "left", eyebrow: "Guide", title: "We spent nothing", subtitle: "A week of free plans", photo: p(2) } },
    { id: "post-type", label: "Post · type only", format: FORMATS.post, d: { ...thumbnailDefaults, layout: "type", panel: "dark", eyebrow: "Field guide", title: "Plan less, do more", subtitle: "Five habits that stick", photo: null } },
    { id: "post-framed", label: "Post · framed light", format: FORMATS.post, d: { ...thumbnailDefaults, layout: "framed", panel: "light", eyebrow: "New", title: "Our Sunday reset", subtitle: "Twenty minutes, every week", photo: p(1) } },
    { id: "yt-type", label: "YouTube · type only light", format: FORMATS.youtube, d: { ...thumbnailDefaults, layout: "type", panel: "light", eyebrow: "Guide", title: "Stop planning on Monday", subtitle: "Do this instead", photo: null } },
    { id: "yt-framed", label: "YouTube · framed", format: FORMATS.youtube, d: { ...thumbnailDefaults, layout: "framed", panel: "dark", eyebrow: "Review", title: "Six months in", subtitle: "What we'd change", photo: p(2) } },
    { id: "pin-bottom", label: "Pin · bottom", format: FORMATS.pin, d: { ...thumbnailDefaults, layout: "bottom", eyebrow: "Checklist", title: "The Sunday reset", subtitle: "Save it for later", photo: p(3) } },
  ];
  for (const t of thumbs)
    out.push({ id: `thumb-${t.id}`, label: t.label, format: t.format, photos: [t.d.photo?.src], draw: (ctx, a) => renderThumbnail(ctx, t.format, t.d, a) });
  return out;
}
