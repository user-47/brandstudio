"use client";

import { useRouter } from "next/navigation";
import { brandPath } from "@/lib/studio/scope";
import { GiveawayEditor, QuestionEditor, ThumbnailEditor, nudge } from "@/components/studio/editors";
import { ToolLayout, Workspace, useDraft } from "@/components/studio/Workspace";
import { mediaKey, type Photo, type Theme } from "@/lib/studio/draw";
import { addToSavedCarousel, newId, type Slide } from "@/lib/studio/templates/carousel";
import { giveawayDefaults, giveawayFormats, renderGiveaway } from "@/lib/studio/templates/giveaway";
import { questionDefaults, questionFormats, renderQuestion } from "@/lib/studio/templates/question";
import { renderThumbnail, thumbnailDefaults, thumbnailFormats } from "@/lib/studio/templates/thumbnail";

/** Asset keys for the photos and videos a design uses. */
const keys = (...ps: (Photo | null | undefined)[]) => ps.map((p) => (p ? mediaKey(p) : undefined));
/** The videos among them, main (first listed) first: any video makes the download an MP4. */
const videosOf = (...ps: (Photo | null | undefined)[]) => ps.filter((p): p is Photo => Boolean(p?.video));

/** "Add to carousel": appends this design as a slide and opens the carousel builder. */
function AddToCarousel({ slide }: { slide: () => Slide }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn btn-outline btn-sm"
      onClick={() => {
        addToSavedCarousel(slide());
        router.push(brandPath("/carousel"));
      }}
    >
      Add to carousel
    </button>
  );
}

export function ThumbnailStudio() {
  const { draft: d, update, reset } = useDraft("thumbnail", thumbnailDefaults, (d, src) => ({ ...d, photo: { src, x: 0.5, y: 0.5, zoom: 1 } }));
  return (
    <ToolLayout
      title="Thumbnail studio"
      intro="One design, re-cropped for YouTube, Instagram, Stories and Pinterest. Keep titles to 3–5 words."
      onReset={reset}
      controls={<ThumbnailEditor d={d} update={update} />}
      workspace={
        <Workspace
          tool="thumbnail"
          name={d.title}
          formats={thumbnailFormats}
          render={(ctx, f, a) => renderThumbnail(ctx, f, d, a)}
          photos={keys(d.photo)}
          videos={videosOf(d.photo)}
          onDrag={(dx, dy) => update((s) => ({ photo: nudge(s.photo, dx, dy) }))}
          deps={d}
          actions={<AddToCarousel slide={() => ({ id: newId(), kind: "cover", d: { ...d } })} />}
        />
      }
    />
  );
}

export function GiveawayStudio() {
  const { draft: d, update, reset } = useDraft("giveaway", giveawayDefaults, (d, src) => ({ ...d, theme: "photo" as Theme, photo: { src, x: 0.5, y: 0.5, zoom: 1 } }));
  return (
    <ToolLayout
      title="Giveaway cards"
      intro="Everything a fair, compliant giveaway post needs. Only name a partner if the partnership is real."
      onReset={reset}
      controls={<GiveawayEditor d={d} update={update} />}
      workspace={
        <Workspace
          tool="giveaway"
          name={d.prize}
          formats={giveawayFormats}
          render={(ctx, f, a) => renderGiveaway(ctx, f, d, a)}
          photos={keys(d.theme === "photo" ? d.photo : null)}
          videos={videosOf(d.theme === "photo" ? d.photo : null)}
          onDrag={d.theme === "photo" ? (dx, dy) => update((s) => ({ photo: nudge(s.photo, dx, dy) })) : undefined}
          deps={d}
          actions={<AddToCarousel slide={() => ({ id: newId(), kind: "giveaway", d: { ...d } })} />}
        />
      }
    />
  );
}

export function QuestionStudio() {
  const { draft: d, update, reset } = useDraft("question", questionDefaults, (d, src) => ({ ...d, theme: "photo" as Theme, photo: { src, x: 0.5, y: 0.5, zoom: 1 } }));
  return (
    <ToolLayout
      title="Question cards"
      intro="Ask-us-anything prompts, this-or-that, polls, and answer slides. For a set of several, use Carousels."
      onReset={reset}
      controls={<QuestionEditor d={d} update={update} />}
      workspace={
        <Workspace
          tool="question"
          name={d.question || d.eyebrow}
          formats={questionFormats}
          render={(ctx, f, a) => renderQuestion(ctx, f, d, a)}
          photos={keys(d.theme === "photo" ? d.photo : null, ...(d.variant === "thisorthat" ? [d.photoA, d.photoB] : []))}
          videos={videosOf(d.theme === "photo" ? d.photo : null, ...(d.variant === "thisorthat" ? [d.photoA, d.photoB] : []))}
          onDrag={d.theme === "photo" ? (dx, dy) => update((s) => ({ photo: nudge(s.photo, dx, dy) })) : undefined}
          deps={d}
          actions={<AddToCarousel slide={() => ({ id: newId(), kind: "question", d: { ...d, slide: "" } })} />}
        />
      }
    />
  );
}
