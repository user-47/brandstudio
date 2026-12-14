"use client";

import { DateField, ListField, Range, Section, Segmented, TextArea, TextField, Toggle } from "@/components/studio/controls";
import Link from "next/link";
import { PhotoPicker } from "@/components/studio/PhotoPicker";
import { brandPath } from "@/lib/studio/scope";
import { LayoutPreviews, type LayoutOption } from "@/components/studio/LayoutPreviews";
import { useBrandLayouts } from "@/components/studio/useBrandLayouts";
import { photoCount, type CustomLayout } from "@/lib/studio/custom";
import { useBrand } from "@/components/studio/BrandContext";
import { STYLES, type StyleId } from "@/lib/brand/styles";
import { mediaKey } from "@/lib/studio/draw";
import { FORMATS } from "@/lib/studio/formats";
import { withStyle } from "@/lib/studio/style";
import { renderText } from "@/lib/studio/templates/slides";
import { renderThumbnail } from "@/lib/studio/templates/thumbnail";
import { CHIP_SIZE, LOGO_SIZE, NUDGE_MAX, TEXT_SIZE, type LogoLayout, type LogoPlace, type Photo, type TextAlign, type TextLayout, type TextPosition, type Theme } from "@/lib/studio/draw";
import { FONT_SETS, type FontId } from "@/lib/studio/fonts";
import { PLATFORM_LINE, SKILL_LINE, type GiveawayDraft } from "@/lib/studio/templates/giveaway";
import { VARIANT_EYEBROW, type QuestionDraft, type QuestionVariant } from "@/lib/studio/templates/question";
import { TEXT_VARIANTS, type EndDraft, type PhotoDraft, type TextDraft } from "@/lib/studio/templates/slides";

import type { ThumbnailDraft } from "@/lib/studio/templates/thumbnail";

/** The editing panels for each design, shared by the single-card tools and the carousel builder. */

type Editor<T> = { d: T; update: (patch: Partial<T>) => void };
/**
 * When `theme` is set (inside a carousel), it applies and the per-card theme control is hidden.
 * `ownBackground`: the slide chose its own background, so an empty photo isn't filled in from the carousel.
 */
type Themed = { theme?: Theme; ownBackground?: boolean };

const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** Dragging right moves the photo right, which means a smaller focal x. */
export const nudge = (p: Photo | null, dx: number, dy: number): Photo | null => (p ? { ...p, x: clamp(p.x - dx * 1.6), y: clamp(p.y - dy * 1.6) } : p);

/** Font set buttons, each showing its own typeface. `allowDefault` adds "Default" (follow the carousel). */
export function FontPicker({ label, value, onChange, allowDefault = false }: { label: string; value: FontId | undefined; onChange: (v: FontId | undefined) => void; allowDefault?: boolean }) {
  const options: { id: FontId | undefined; label: string; hint: string; family?: string }[] = [
    ...(allowDefault ? [{ id: undefined, label: "Default", hint: "Same as the carousel" }] : []),
    ...FONT_SETS.map((f) => ({ id: f.id, label: f.label, hint: f.hint, family: `var(${f.display})` })),
  ];
  const current = allowDefault ? value : (value ?? "signature");
  return (
    <div className="space-y-1.5" role="radiogroup" aria-label={label}>
      <p className="text-[0.8rem] font-medium text-ink/80">{label}</p>
      <div className="grid grid-cols-2 gap-2">
        {options.map((o) => (
          <button
            key={o.id ?? "default"}
            type="button"
            role="radio"
            aria-checked={current === o.id}
            onClick={() => onChange(o.id)}
            className={`rounded-xl px-3 py-2 text-left ring-1 transition-shadow ${current === o.id ? "bg-white ring-2 ring-champagne" : "bg-white/60 ring-ink/15 hover:ring-champagne/70"}`}
          >
            <span className="block text-[1.05rem] font-semibold leading-tight text-ink" style={o.family ? { fontFamily: o.family } : undefined}>
              {o.label}
            </span>
            <span className="block text-[0.68rem] text-stone">{o.hint}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** A grid of layout choices, each with a one-line hint. */
export function LayoutPicker<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string; hint: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="space-y-1.5" role="radiogroup" aria-label={label}>
      <p className="text-[0.8rem] font-medium text-ink/80">{label}</p>
      <div className="grid grid-cols-2 gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={`rounded-xl px-3 py-2 text-left ring-1 transition-shadow ${value === o.value ? "bg-white ring-2 ring-champagne" : "bg-white/60 ring-ink/15 hover:ring-champagne/70"}`}
          >
            <span className="block text-[0.85rem] font-medium leading-tight text-ink">{o.label}</span>
            <span className="block text-[0.68rem] leading-snug text-stone">{o.hint}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const THUMB_LAYOUTS: { value: ThumbnailDraft["layout"]; label: string; hint: string; trend?: boolean }[] = [
  { value: "left", label: "Left", hint: "Text on the left over the photo" },
  { value: "bottom", label: "Bottom", hint: "Text along the bottom over the photo" },
  { value: "split", label: "Split panel", hint: "A colour panel beside the photo" },
  { value: "framed", label: "Framed", hint: "The photo in a frame, text beside or below" },
  { value: "type", label: "Type only", hint: "A big title on colour, no photo", trend: true },
];

const key = (p: Photo | null | undefined) => (p ? mediaKey(p) : undefined);

/** Picker options for the brand's own layouts ("custom:<id>"), including one a design already uses. */
function customOptions(layouts: CustomLayout[], current: CustomLayout | undefined): { options: LayoutOption<string>[]; find: (v: string) => CustomLayout | undefined } {
  const all = current && !layouts.some((l) => l.id === current.id) ? [current, ...layouts] : layouts;
  return {
    options: all.map((l) => ({ value: `custom:${l.id}`, label: l.name, hint: "Your layout, made from a design you liked" })),
    find: (v) => all.find((l) => `custom:${l.id}` === v),
  };
}

/** Photo pickers for a custom layout's photos 1–3. */
function CustomPhotos({ layout, photos, onChange }: { layout: CustomLayout; photos: (Photo | null)[]; onChange: (i: number, p: Photo | null) => void }) {
  const n = photoCount(layout.spec);
  if (!n) return null;
  return (
    <Section title={n > 1 ? "Photos" : "Photo or video"}>
      {Array.from({ length: n }, (_, i) => (
        <PhotoPicker key={i} label={n > 1 ? `Photo ${i + 1}` : "Photo or video"} value={photos[i] ?? null} onChange={(p) => onChange(i, p)} allowNone={i > 0} />
      ))}
    </Section>
  );
}

/**
 * A design's own design style: "Brand" follows the kit, any other style is just for this design.
 * `value` unset means the brand's.
 */
export function StyleChoice({ value, onChange, note }: { value: StyleId | undefined; onChange: (v: StyleId | undefined) => void; note?: string }) {
  const { brand } = useBrand();
  const own = STYLES.find((s) => s.id === brand.theme.style);
  const options: { value: string; label: string; hint: string }[] = [
    { value: "brand", label: `Brand (${own?.label ?? "default"})`, hint: "The brand kit's style" },
    ...STYLES.filter((s) => s.id !== brand.theme.style).map((s) => ({ value: s.id, label: s.label, hint: s.hint })),
  ];
  return (
    <div className="space-y-1.5">
      <LayoutPicker label="Design style" value={value && value !== brand.theme.style ? value : "brand"} onChange={(v) => onChange(v === "brand" ? undefined : (v as StyleId))} options={options} />
      {note && <p className="text-[0.72rem] text-stone">{note}</p>}
    </div>
  );
}

const POSITIONS: { value: TextPosition; label: string }[] = [
  { value: "top", label: "Top" },
  { value: "middle", label: "Middle" },
  { value: "bottom", label: "Bottom" },
];

/**
 * Typeface, size and placement of a design's text. Only the options a design supports are shown;
 * anything not set uses the design's own default, so untouched designs look exactly as before.
 */
export function TextLayoutSection({
  value,
  onChange,
  defaultPosition,
  defaultAlign = "left",
  positions = true,
  align = false,
  inCarousel = false,
  chip = false,
  note,
}: {
  value: TextLayout | undefined;
  onChange: (v: TextLayout) => void;
  defaultPosition: TextPosition;
  defaultAlign?: TextAlign;
  positions?: boolean;
  align?: boolean;
  inCarousel?: boolean;
  /** The design has a label chip with text in it, so show its size control. */
  chip?: boolean;
  note?: string;
}) {
  const v = value ?? {};
  const set = (p: Partial<TextLayout>) => onChange({ ...v, ...p });
  const nudge = v.nudge ?? 0;
  const changed = v.size !== undefined || v.position !== undefined || v.nudge !== undefined || v.align !== undefined || v.chip !== undefined;
  return (
    <Section title="Text style">
      <FontPicker label="Typeface" value={v.font} onChange={(font) => set({ font })} allowDefault={inCarousel} />
      <Range label="Text size" value={v.size ?? 1} min={TEXT_SIZE.min} max={TEXT_SIZE.max} step={0.05} onChange={(size) => set({ size })} format={(x) => `${Math.round(x * 100)}%`} />
      {chip && (
        <Range label="Label chip size" value={v.chip ?? 1} min={CHIP_SIZE.min} max={CHIP_SIZE.max} step={0.05} onChange={(c) => set({ chip: c })} format={(x) => `${Math.round(x * 100)}%`} />
      )}
      {positions && <Segmented label="Position" value={v.position ?? defaultPosition} onChange={(position) => set({ position })} options={POSITIONS} />}
      <Range
        label="Fine-tune up or down"
        value={nudge}
        min={-NUDGE_MAX}
        max={NUDGE_MAX}
        step={0.005}
        onChange={(n) => set({ nudge: Math.abs(n) < 0.004 ? 0 : n })}
        format={(x) => (Math.abs(x) < 0.004 ? "centred" : `${x < 0 ? "up" : "down"} ${Math.round(Math.abs(x) * 100)}%`)}
      />
      {align && (
        <Segmented
          label="Alignment"
          value={v.align ?? defaultAlign}
          onChange={(a) => set({ align: a })}
          options={[
            { value: "left", label: "Left" },
            { value: "center", label: "Centre" },
          ]}
        />
      )}
      {note && <p className="text-[0.72rem] text-stone">{note}</p>}
      {changed && (
        <button type="button" className="text-[0.78rem] text-stone underline underline-offset-4 hover:text-ink" onClick={() => onChange({ font: v.font })}>
          Reset size and position
        </button>
      )}
    </Section>
  );
}

const LOGO_SPOTS: { value: LogoPlace; label: string }[] = [
  { value: "top-left", label: "Top left" },
  { value: "top-center", label: "Top centre" },
  { value: "top-right", label: "Top right" },
  { value: "bottom-left", label: "Bottom left" },
  { value: "inline", label: "With the text" },
  { value: "bottom-right", label: "Bottom right" },
];

/**
 * The brand logo on a design: show or hide, size, and where it sits.
 * `show`/`onShow` are separate because some designs already keep their own on/off setting.
 */
export function LogoSection({
  value,
  onChange,
  show,
  onShow,
  defaultPlace,
  allowInline = false,
}: {
  value: LogoLayout | undefined;
  onChange: (v: LogoLayout) => void;
  show: boolean;
  onShow: (v: boolean) => void;
  defaultPlace: LogoPlace;
  allowInline?: boolean;
}) {
  const v = value ?? {};
  const place = v.place ?? defaultPlace;
  const spots = LOGO_SPOTS.filter((o) => allowInline || o.value !== "inline");
  return (
    <Section title="Logo">
      <Toggle label="Show the logo" checked={show} onChange={onShow} />
      {show && (
        <>
          <Range label="Logo size" value={v.size ?? 1} min={LOGO_SIZE.min} max={LOGO_SIZE.max} step={0.05} onChange={(size) => onChange({ ...v, size })} format={(x) => `${Math.round(x * 100)}%`} />
          <div className="space-y-1.5" role="radiogroup" aria-label="Logo position">
            <p className="text-[0.8rem] font-medium text-ink/80">Position</p>
            <div className="grid grid-cols-3 gap-2">
              {spots.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={place === o.value}
                  onClick={() => onChange({ ...v, place: o.value })}
                  className={`rounded-xl px-2 py-2 text-[0.75rem] font-medium ring-1 transition-shadow ${place === o.value ? "bg-white text-ink ring-2 ring-champagne" : "bg-white/60 text-ink/80 ring-ink/15 hover:ring-champagne/70"}`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          {(v.size !== undefined || v.place !== undefined) && (
            <button type="button" className="text-[0.78rem] text-stone underline underline-offset-4 hover:text-ink" onClick={() => onChange({ show: v.show })}>
              Reset logo size and position
            </button>
          )}
        </>
      )}
    </Section>
  );
}

export const THEMES: { value: Theme; label: string }[] = [
  { value: "photo", label: "Photo" },
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
];

/** `inCarousel`: the typeface can follow the carousel's. */
/** `designStyle`: the carousel's style, so a cover's layout previews match it. */
export function ThumbnailEditor({ d, update, inCarousel = false, designStyle }: Editor<ThumbnailDraft> & { inCarousel?: boolean; designStyle?: StyleId }) {
  const format = inCarousel ? FORMATS.post : FORMATS.youtube;
  const custom = customOptions(useBrandLayouts(), d.custom);
  const value = d.layout === "custom" && d.custom ? `custom:${d.custom.id}` : d.layout;
  const pick = (v: string) => {
    const l = custom.find(v);
    update(l ? { layout: "custom", custom: l } : { layout: v as ThumbnailDraft["layout"] });
  };
  return (
    <>
      {d.layout === "custom" && d.custom && (
        <CustomPhotos
          layout={d.custom}
          photos={[d.photo, ...(d.photos ?? [])]}
          onChange={(i, p) => (i === 0 ? update({ photo: p }) : update({ photos: Object.assign([null, null], d.photos ?? [], { [i - 1]: p }) }))}
        />
      )}
      {d.layout !== "type" && d.layout !== "custom" && (
        <Section title="Photo or video">
          <PhotoPicker label={d.layout === "framed" ? "Photo or video in the frame" : "Background photo or video"} value={d.photo} onChange={(photo) => update({ photo })} />
        </Section>
      )}
      <Section title="Text">
        <TextField label="Label chip" value={d.eyebrow} onChange={(eyebrow) => update({ eyebrow })} placeholder="e.g. Japan" max={24} />
        <TextField label="Title" value={d.title} onChange={(title) => update({ title })} max={60} />
        <TextField label="Subtitle" value={d.subtitle} onChange={(subtitle) => update({ subtitle })} max={70} hint="optional" />
      </Section>
      <Section title="Layout">
        <LayoutPreviews<string>
          label="Layout"
          value={value}
          onChange={pick}
          options={[...THUMB_LAYOUTS, ...custom.options]}
          format={format}
          photos={[key(d.photo), ...(d.photos ?? []).map(key)]}
          deps={[d, designStyle, custom.options.length]}
          render={(ctx, v, a) => {
            const l = custom.find(v);
            const next = l ? { ...d, layout: "custom" as const, custom: l } : { ...d, layout: v as ThumbnailDraft["layout"] };
            withStyle(inCarousel ? designStyle : d.style, () => renderThumbnail(ctx, format, { ...next, style: undefined }, a));
          }}
        />
        {!inCarousel && <StyleChoice value={d.style} onChange={(style) => update({ style })} note="Just for this thumbnail. The brand kit sets the default." />}
        {!inCarousel && (
          <p className="text-[0.72rem] text-stone">
            Seen a thumbnail you like?{" "}
            <Link href={brandPath("/inspiration")} className="underline underline-offset-4 hover:text-ink">
              Match a design
            </Link>
            .
          </p>
        )}
        {(d.layout === "split" || d.layout === "type" || d.layout === "framed") && (
          <Segmented
            label={d.layout === "split" ? "Panel colour" : "Background"}
            value={d.panel}
            onChange={(panel) => update({ panel })}
            options={[
              { value: "dark", label: "Dark" },
              { value: "light", label: "Light" },
            ]}
          />
        )}
        {(d.layout === "left" || d.layout === "bottom") && <Range label="Shade behind text" value={d.shade} min={0.3} max={1} step={0.01} onChange={(shade) => update({ shade })} format={(v) => `${Math.round(v * 100)}%`} />}
        <Toggle label="Accent line" checked={d.accent} onChange={(accent) => update({ accent })} />
      </Section>
      <LogoSection value={d.logo} onChange={(logo) => update({ logo })} show={d.emblem} onShow={(emblem) => update({ emblem })} defaultPlace="top-right" />
      <TextLayoutSection
        value={d.textLayout}
        onChange={(textLayout) => update({ textLayout })}
        defaultPosition={d.layout === "bottom" ? "bottom" : d.layout === "framed" ? "top" : "middle"}
        positions={d.layout !== "split"}
        align={d.layout === "bottom" || d.layout === "type" || d.layout === "framed"}
        inCarousel={inCarousel}
        chip={Boolean(d.eyebrow.trim())}
        note={
          d.layout === "split"
            ? "With the split panel, the text sits in the panel; size and fine-tune still apply."
            : d.layout === "left"
              ? "Alignment is available with the Bottom, Framed and Type layouts."
              : d.layout === "framed"
                ? "On wide formats the text sits beside the photo, left-aligned."
                : undefined
        }
      />
    </>
  );
}

function BackgroundSection({ d, update, theme, ownBackground = false }: Editor<{ theme: Theme; photo: Photo | null }> & Themed) {
  const t = theme ?? d.theme;
  if (theme && t !== "photo") return null;
  return (
    <Section title="Look">
      {!theme && <Segmented label="Background" value={d.theme} onChange={(v) => update({ theme: v })} options={THEMES} />}
      {t === "photo" && (
        <PhotoPicker
          label={!theme || ownBackground ? "Background photo or video" : "Background photo or video (leave empty to reuse the carousel's first photo)"}
          value={d.photo}
          onChange={(photo) => update({ photo })}
          allowNone={Boolean(theme) && !ownBackground}
        />
      )}
    </Section>
  );
}

export function GiveawayEditor({ d, update, theme, ownBackground }: Editor<GiveawayDraft> & Themed) {
  return (
    <>
      <BackgroundSection d={d} update={update} theme={theme} ownBackground={ownBackground} />
      <Section title="Prize">
        <TextField label="Headline" value={d.headline} onChange={(headline) => update({ headline })} max={20} />
        <TextField label="Prize" value={d.prize} onChange={(prize) => update({ prize })} max={70} />
        <TextArea label="Details" value={d.details} onChange={(details) => update({ details })} rows={2} hint="optional" />
      </Section>
      <Section title="How to enter">
        <ListField label="Step" items={d.steps} onChange={(steps) => update({ steps })} max={4} />
      </Section>
      <Section title="Dates & rules">
        <div className="grid grid-cols-2 gap-3">
          <DateField label="Ends" value={d.deadline} onChange={(deadline) => update({ deadline })} />
          <TextField label="Time" value={d.deadlineNote} onChange={(deadlineNote) => update({ deadlineNote })} />
        </div>
        <TextField label="Who can enter" value={d.eligibility} onChange={(eligibility) => update({ eligibility })} />
        <TextField label="Rules link" value={d.rules} onChange={(rules) => update({ rules })} />
        <Toggle label="Skill-testing question" hint={`Usually required for Canadian giveaways. Adds: “${SKILL_LINE}”`} checked={d.skillTesting} onChange={(skillTesting) => update({ skillTesting })} />
        <Toggle label="Instagram release line" hint={`Required by Instagram. Adds: “${PLATFORM_LINE}”`} checked={d.platformLine} onChange={(platformLine) => update({ platformLine })} />
      </Section>
      <Section title="Partnership">
        <TextField label="Partner name" value={d.partner} onChange={(partner) => update({ partner })} hint="only if real" />
        <Toggle label="Paid or gifted partnership (#ad)" checked={d.partnered} onChange={(partnered) => update({ partnered })} />
      </Section>
      <TextLayoutSection value={d.textLayout} onChange={(textLayout) => update({ textLayout })} defaultPosition="middle" inCarousel={Boolean(theme)} />
      <LogoSection value={d.logo} onChange={(logo) => update({ logo })} show={d.logo?.show ?? true} onShow={(show) => update({ logo: { ...d.logo, show } })} defaultPlace="inline" allowInline />
      <p className="px-1 text-[0.72rem] leading-relaxed text-stone">
        Not legal advice. Contest rules differ by province (Quebec has extra requirements); check the full rules with a lawyer before your first giveaway.
      </p>
    </>
  );
}

export function QuestionEditor({ d, update, theme, inCarousel = false }: Editor<QuestionDraft> & Themed & { inCarousel?: boolean }) {
  const setVariant = (variant: QuestionVariant) => update({ variant, eyebrow: VARIANT_EYEBROW[variant] });
  return (
    <>
      <Section title="Card type">
        <Segmented
          label="Type"
          value={d.variant}
          onChange={setVariant}
          options={[
            { value: "ask", label: "Ask us" },
            { value: "thisorthat", label: "This or that" },
            { value: "poll", label: "Poll" },
            { value: "answer", label: "Answer" },
          ]}
        />
        {!theme && <Segmented label="Background" value={d.theme} onChange={(v) => update({ theme: v })} options={THEMES} />}
        {(theme ?? d.theme) === "photo" && (
          <PhotoPicker label="Background photo or video" value={d.photo} onChange={(photo) => update({ photo })} />
        )}
      </Section>
      <Section title="Words">
        <TextField label={d.variant === "answer" ? "Label" : "Headline"} value={d.eyebrow} onChange={(eyebrow) => update({ eyebrow })} max={28} />
        <TextArea label="Question" value={d.question} onChange={(question) => update({ question })} rows={2} hint={d.variant === "thisorthat" ? "optional" : undefined} />
        {d.variant === "answer" && (
          <>
            <TextArea label="Our answer" value={d.answer} onChange={(answer) => update({ answer })} rows={6} />
            {!inCarousel && <TextField label="Slide number" value={d.slide} onChange={(slide) => update({ slide })} placeholder="e.g. 2/6" max={6} hint="optional" />}
          </>
        )}
        {d.variant === "poll" && <ListField label="Option" items={d.options} onChange={(options) => update({ options })} max={4} />}
        {d.variant === "thisorthat" && (
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Option A" value={d.options[0] ?? ""} onChange={(v) => update({ options: [v, d.options[1] ?? ""] })} max={24} />
            <TextField label="Option B" value={d.options[1] ?? ""} onChange={(v) => update({ options: [d.options[0] ?? "", v] })} max={24} />
          </div>
        )}
        {!inCarousel && <TextField label="Footer" value={d.footer} onChange={(footer) => update({ footer })} />}
      </Section>
      {d.variant === "thisorthat" && (
        <Section title="Option photos or videos">
          <PhotoPicker label="Option A" value={d.photoA} onChange={(photoA) => update({ photoA })} allowNone />
          <PhotoPicker label="Option B" value={d.photoB} onChange={(photoB) => update({ photoB })} allowNone />
          <p className="text-[0.72rem] text-stone">With videos in both, the background video (or Option A) sets the length and sound.</p>
        </Section>
      )}
      <TextLayoutSection value={d.textLayout} onChange={(textLayout) => update({ textLayout })} defaultPosition="middle" inCarousel={inCarousel} />
      <LogoSection value={d.logo} onChange={(logo) => update({ logo })} show={d.logo?.show ?? true} onShow={(show) => update({ logo: { ...d.logo, show } })} defaultPlace="bottom-left" />
    </>
  );
}

/** What the headline and text fields mean in each text layout. */
const WORDS: Record<NonNullable<TextDraft["variant"]>, { heading: string; body: string; hint?: string }> = {
  standard: { heading: "Headline", body: "Text", hint: "start a line with - for a bullet" },
  number: { heading: "Headline", body: "Text", hint: "start a line with - for a bullet" },
  quote: { heading: "Quote", body: "Who said it", hint: "e.g. Ana, co-founder" },
  stat: { heading: "Figure", body: "What it means", hint: "the figure is best short, like 72% or 3×" },
  split: { heading: "Headline", body: "Text", hint: "start a line with - for a bullet" },
  checklist: { heading: "Headline", body: "Items", hint: "one item per line" },
  plans: { heading: "The question", body: "Plans", hint: "one plan per line, 2 to 4; the last is the pick" },
  custom: { heading: "Headline", body: "Text", hint: "list layouts use one line per row" },
};

/** `designStyle`: the carousel's style, so the layout previews match it. */
export function TextEditor({ d, update, theme, ownBackground, designStyle }: Editor<TextDraft> & Themed & { designStyle?: StyleId }) {
  const variant = d.variant === "custom" && !d.custom ? "standard" : (d.variant ?? "standard");
  const custom = customOptions(useBrandLayouts(), d.custom);
  const value = variant === "custom" && d.custom ? `custom:${d.custom.id}` : variant;
  const pick = (v: string) => {
    const l = custom.find(v);
    update(l ? { variant: "custom", custom: l } : { variant: v as TextDraft["variant"] });
  };
  const hasCta = variant === "custom" && d.custom?.spec.blocks.some((b) => b.role === "cta");
  return (
    <>
      <Section title="Layout">
        <LayoutPreviews<string>
          label="Layout"
          value={value}
          onChange={pick}
          options={[...TEXT_VARIANTS, ...custom.options]}
          format={FORMATS.post}
          photos={[key(d.inset), key(d.photo), ...(d.photos ?? []).map(key)]}
          deps={[d, theme, designStyle, custom.options.length]}
          render={(ctx, v, a) => {
            const l = custom.find(v);
            const next = l ? { ...d, variant: "custom" as const, custom: l } : { ...d, theme: theme ?? d.theme, variant: v as TextDraft["variant"] };
            withStyle(designStyle, () => renderText(ctx, FORMATS.post, next, a));
          }}
        />
        {custom.options.length === 0 && (
          <p className="text-[0.72rem] text-stone">
            Want a layout of your own?{" "}
            <Link href={brandPath("/inspiration")} className="underline underline-offset-4 hover:text-ink">
              Upload a design you like
            </Link>{" "}
            and it becomes one.
          </p>
        )}
      </Section>
      {variant === "custom" && d.custom && (
        <CustomPhotos
          layout={d.custom}
          photos={[d.inset ?? d.photo, ...(d.photos ?? [])]}
          onChange={(i, p) => (i === 0 ? update({ inset: p }) : update({ photos: Object.assign([null, null], d.photos ?? [], { [i - 1]: p }) }))}
        />
      )}
      {variant !== "split" && variant !== "custom" && <BackgroundSection d={d} update={update} theme={theme} ownBackground={ownBackground} />}
      <Section title="Words">
        <TextField label="Label chip" value={d.eyebrow} onChange={(eyebrow) => update({ eyebrow })} placeholder="e.g. Tip 01" max={24} hint={variant === "number" ? "its number is shown big" : undefined} />
        <TextField label={WORDS[variant].heading} value={d.heading} onChange={(heading) => update({ heading })} max={variant === "stat" ? 12 : variant === "quote" ? 160 : 80} />
        <TextArea label={WORDS[variant].body} value={d.body} onChange={(body) => update({ body })} rows={variant === "quote" ? 2 : 6} hint={WORDS[variant].hint} />
        {hasCta && <TextField label="Button" value={d.cta ?? ""} onChange={(cta) => update({ cta })} max={32} />}
      </Section>
      {(variant === "standard" || variant === "split") && (
        <Section title={variant === "split" ? "Photo or video" : "Photo or video in the slide"}>
          <PhotoPicker
            label={variant === "split" ? "Photo or video across the top" : "Optional photo or video above the text"}
            value={d.inset}
            onChange={(inset) => update({ inset })}
            allowNone={variant === "standard"}
          />
        </Section>
      )}
      <TextLayoutSection value={d.textLayout} onChange={(textLayout) => update({ textLayout })} defaultPosition="middle" align inCarousel={Boolean(theme)} chip={Boolean(d.eyebrow.trim())} />
      <LogoSection value={d.logo} onChange={(logo) => update({ logo })} show={d.logo?.show ?? false} onShow={(show) => update({ logo: { ...d.logo, show } })} defaultPlace="top-right" />
    </>
  );
}

export function PhotoSlideEditor({ d, update }: Editor<PhotoDraft>) {
  return (
    <>
      <Section title="Photo or video">
        <PhotoPicker label="Photo or video" value={d.photo} onChange={(photo) => update({ photo })} />
      </Section>
      <Section title="Words">
        <TextField label="Label chip" value={d.label} onChange={(label) => update({ label })} placeholder="e.g. Kyoto" max={30} hint="optional" />
        <TextArea label="Caption" value={d.caption} onChange={(caption) => update({ caption })} rows={2} hint="optional" />
      </Section>
      <TextLayoutSection value={d.textLayout} onChange={(textLayout) => update({ textLayout })} defaultPosition="bottom" align inCarousel chip={Boolean(d.label.trim())} />
      <LogoSection value={d.logo} onChange={(logo) => update({ logo })} show={d.emblem} onShow={(emblem) => update({ emblem })} defaultPlace="top-right" />
    </>
  );
}

export function EndEditor({ d, update, theme, ownBackground }: Editor<EndDraft> & Themed) {
  return (
    <>
      <BackgroundSection d={d} update={update} theme={theme} ownBackground={ownBackground} />
      <Section title="Words">
        <TextField label="Headline" value={d.headline} onChange={(headline) => update({ headline })} max={40} />
        <TextArea label="Message" value={d.body} onChange={(body) => update({ body })} rows={3} />
        <TextField label="Button" value={d.cta} onChange={(cta) => update({ cta })} max={32} hint="optional" />
      </Section>
      <TextLayoutSection value={d.textLayout} onChange={(textLayout) => update({ textLayout })} defaultPosition="middle" defaultAlign="center" align inCarousel={Boolean(theme)} />
      <LogoSection value={d.logo} onChange={(logo) => update({ logo })} show={d.logo?.show ?? true} onShow={(show) => update({ logo: { ...d.logo, show } })} defaultPlace="inline" allowInline />
    </>
  );
}
