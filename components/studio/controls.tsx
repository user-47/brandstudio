"use client";

import { useId } from "react";

/** Form controls for the studio — compact, labelled, keyboard-friendly. */

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4 rounded-2xl border border-white/80 bg-white/60 p-5 shadow-card">
      <legend className="sr-only">{title}</legend>
      <p aria-hidden className="eyebrow text-[0.62rem] text-bronze">
        {title}
      </p>
      {children}
    </fieldset>
  );
}

function Label({ htmlFor, label, hint }: { htmlFor: string; label: string; hint?: string }) {
  return (
    <label htmlFor={htmlFor} className="flex items-baseline justify-between gap-3 text-[0.8rem] font-medium text-ink/80">
      {label}
      {hint && <span className="text-[0.7rem] font-normal text-stone">{hint}</span>}
    </label>
  );
}

const inputCls =
  "w-full rounded-xl border border-rule bg-white px-3.5 py-2.5 text-[0.92rem] text-ink outline-none transition-shadow placeholder:text-stone focus:border-champagne focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--champagne)_40%,transparent)]";

export function TextField({ label, value, onChange, hint, placeholder, max }: { label: string; value: string; onChange: (v: string) => void; hint?: string; placeholder?: string; max?: number }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} label={label} hint={hint ?? (max ? `${value.length}/${max}` : undefined)} />
      <input id={id} className={inputCls} value={value} placeholder={placeholder} maxLength={max} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function TextArea({ label, value, onChange, hint, rows = 3, placeholder }: { label: string; value: string; onChange: (v: string) => void; hint?: string; rows?: number; placeholder?: string }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} label={label} hint={hint} />
      <textarea id={id} rows={rows} className={`${inputCls} resize-y leading-relaxed`} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} label={label} />
      <input id={id} type="date" className={inputCls} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="space-y-1.5" role="radiogroup" aria-label={label}>
      <p className="text-[0.8rem] font-medium text-ink/80">{label}</p>
      <div className="flex flex-wrap gap-1 rounded-full bg-taupe/40 p-1">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={`flex-1 whitespace-nowrap rounded-full px-3 py-1.5 text-[0.8rem] font-medium transition-all ${
              value === o.value ? "bg-white text-ink shadow-tile" : "text-ink/75 hover:text-ink"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <label htmlFor={id} className="text-[0.85rem] leading-snug text-ink/85">
        {label}
        {hint && <span className="mt-0.5 block text-[0.72rem] text-stone">{hint}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-[image:var(--gloss)]" : "bg-taupe"}`}
      >
        <span className={`absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`} />
      </button>
    </div>
  );
}

export function Range({ label, value, min, max, step, onChange, format }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format?: (v: number) => string }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} label={label} hint={format ? format(value) : String(value)} />
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-champagne-lo" />
    </div>
  );
}

/** Editable list of short text items (e.g. giveaway steps, poll options). */
export function ListField({ label, items, onChange, max, placeholder }: { label: string; items: string[]; onChange: (v: string[]) => void; max: number; placeholder?: string }) {
  return (
    <div className="space-y-2">
      <p className="text-[0.8rem] font-medium text-ink/80">{label}</p>
      {items.map((item, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-taupe/60 text-[0.72rem] font-semibold">{i + 1}</span>
          <input aria-label={`${label} ${i + 1}`} className={inputCls} value={item} placeholder={placeholder} onChange={(e) => onChange(items.map((v, j) => (j === i ? e.target.value : v)))} />
          <button type="button" aria-label={`Remove ${label.toLowerCase()} ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink/70 hover:bg-taupe/50 hover:text-ink">
            ×
          </button>
        </div>
      ))}
      {items.length < max && (
        <button type="button" onClick={() => onChange([...items, ""])} className="text-[0.8rem] font-medium text-bronze underline underline-offset-4">
          + Add
        </button>
      )}
    </div>
  );
}
