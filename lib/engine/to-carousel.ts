import type { Photo } from "@/lib/studio/draw";
import { carouselDefaults, newId, type CarouselDraft, type Slide } from "@/lib/studio/templates/carousel";
import { questionDefaults } from "@/lib/studio/templates/question";
import { endDefaults, textDefaults } from "@/lib/studio/templates/slides";
import { thumbnailDefaults, type ThumbnailDraft } from "@/lib/studio/templates/thumbnail";
import { suits } from "@/lib/studio/layouts";
import type { TextVariant } from "@/lib/studio/templates/slides";
import { packName, type ContentPack, type SlideLayout } from "./schema";

const COVER: Partial<Record<SlideLayout, ThumbnailDraft["layout"]>> = { "photo-cover": "bottom", "type-cover": "type", "framed-cover": "framed" };
const TEXT: Partial<Record<SlideLayout, TextVariant>> = { standard: "standard", number: "number", quote: "quote", stat: "stat", split: "split", checklist: "checklist", plans: "plans" };

/**
 * A content pack's carousel as a studio CarouselDraft, following BRAND.md: photo cover,
 * ivory card slides, espresso end slide with the gloss CTA. `photos` maps slide index to a
 * photo; the cover falls back to the studio's default photo until one is picked.
 */
export function packToCarousel(pack: ContentPack, photos: Record<number, Photo> = {}): CarouselDraft {
  const slides: Slide[] = (pack.carousel?.slides ?? []).map((s, i): Slide => {
    const id = newId();
    const photo = photos[i] ?? null;
    switch (s.kind) {
      case "cover":
        return {
          id,
          kind: "cover",
          d: { ...thumbnailDefaults, layout: (s.layout && COVER[s.layout]) || "bottom", eyebrow: s.eyebrow, title: s.title, subtitle: s.body, photo: photo ?? thumbnailDefaults.photo },
        };
      case "text": {
        const d = { ...textDefaults, eyebrow: s.eyebrow, heading: s.title, body: s.body, inset: photo };
        // The engine's layout, if the words really suit it; standard otherwise.
        const variant = s.layout ? TEXT[s.layout] : undefined;
        return { id, kind: "text", d: { ...d, variant: variant && suits(d, variant) ? variant : "standard" } };
      }
      case "question":
        return {
          id,
          kind: "question",
          d: { ...questionDefaults, variant: "answer", eyebrow: s.eyebrow || "Good to know", question: s.title, answer: s.body },
        };
      case "end":
        return { id, kind: "end", ownTheme: true, d: { ...endDefaults, theme: "dark", headline: s.title, body: s.body, cta: s.cta || endDefaults.cta } };
    }
  });
  return { ...carouselDefaults, name: packName(pack), theme: "light", slides, active: 0 };
}
