"use client";

// Form controls designed so that "not answered" is always distinguishable from 0.
// Nothing is pre-filled with an invented value.

import { Controller, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { cn } from "@/lib/utils";

const inputClass =
  "h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive dark:bg-input/30";

export function Field({ label, htmlFor, hint, error, children, className }: { label: React.ReactNode; htmlFor?: string; hint?: React.ReactNode; error?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="block text-sm font-medium">{label}</label>
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(inputClass, props.className)} />;
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn(inputClass, "h-auto min-h-20 py-2", props.className)} />;
}

export function NativeSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cn(inputClass, "pr-8", props.className)} />;
}

// ---------------------------------------------------------------------------

/**
 * 0–10 rating as eleven tap targets. Starts unanswered (null) so a missing answer is
 * never confused with 0. One tap sets a value; tapping the chosen value again — or the
 * small "clear" button — unsets it. Arrow keys move the value; Delete clears it.
 */
export function ScaleInput({ value, onChange, id, invalid, low = "Not at all", high = "Extremely", disabled, label, anchors = true }: { value: number | null | undefined; onChange: (v: number | null) => void; id?: string; invalid?: boolean; low?: string; high?: string; disabled?: boolean; label?: string; anchors?: boolean }) {
  const unset = value == null;
  const onKey = (e: React.KeyboardEvent) => {
    if (disabled) return;
    const v = value ?? -1;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); onChange(Math.min(10, v + 1)); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); onChange(Math.max(0, v < 0 ? 0 : v - 1)); }
    else if (e.key === "Home") { e.preventDefault(); onChange(0); }
    else if (e.key === "End") { e.preventDefault(); onChange(10); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); onChange(null); }
    else if (/^[0-9]$/.test(e.key)) { e.preventDefault(); onChange(Number(e.key)); }
  };
  return (
    <div id={id} className="min-w-0">
      <div
        role="radiogroup"
        aria-label={label}
        aria-invalid={invalid || undefined}
        onKeyDown={onKey}
        className={cn("grid grid-cols-11 gap-0.5 rounded-lg p-0.5", invalid && unset && "ring-1 ring-destructive/60")}
      >
        {Array.from({ length: 11 }, (_, i) => {
          const on = value === i;
          const below = !unset && i < (value as number);
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`${i}${i === 0 ? ` (${low})` : i === 10 ? ` (${high})` : ""}`}
              tabIndex={on || (unset && i === 0) ? 0 : -1}
              disabled={disabled}
              onClick={() => onChange(on ? null : i)}
              className={cn(
                "h-8 min-w-0 rounded-md text-xs tabular transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50",
                on ? "bg-primary font-semibold text-primary-foreground shadow-sm" : below ? "bg-primary/15 text-foreground hover:bg-primary/25" : "bg-muted/70 text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              {i}
            </button>
          );
        })}
      </div>
      {anchors && <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span>{low}</span>
        {unset ? <span className="italic">not answered</span> : (
          <button type="button" className="rounded px-1 underline-offset-2 hover:text-foreground hover:underline" onClick={() => onChange(null)} disabled={disabled}>clear</button>
        )}
        <span>{high}</span>
      </div>}
    </div>
  );
}

export function ScaleField<T extends FieldValues>({ control, name, label, hint, low, high, required }: { control: Control<T>; name: FieldPath<T>; label: React.ReactNode; hint?: string; low?: string; high?: string; required?: boolean }) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-medium">{label}{required && <span className="text-muted-foreground"> *</span>}</span>
            <span className="inline-flex shrink-0 items-baseline gap-2">
              {field.value != null && <button type="button" onClick={() => field.onChange(null)} className="text-[11px] text-muted-foreground hover:text-foreground hover:underline">clear</button>}
              <span className={cn("text-sm tabular", field.value == null ? "text-muted-foreground" : "font-semibold")}>{field.value == null ? "—" : `${field.value}/10`}</span>
            </span>
          </div>
          <ScaleInput value={field.value} onChange={field.onChange} invalid={!!fieldState.error} low={low} high={high} anchors={low !== undefined || high !== undefined} label={typeof label === "string" ? label : undefined} />
          {hint && !fieldState.error && <p className="text-xs text-muted-foreground">{hint}</p>}
          {fieldState.error && <p role="alert" className="text-xs text-destructive">{fieldState.error.message}</p>}
        </div>
      )}
    />
  );
}

/** Yes / No / (unanswered). */
export function YesNoInput({ value, onChange, allowUnset = true }: { value: boolean | null | undefined; onChange: (v: boolean | null) => void; allowUnset?: boolean }) {
  const opts: { v: boolean; label: string }[] = [{ v: true, label: "Yes" }, { v: false, label: "No" }];
  return (
    <div role="radiogroup" className="inline-flex gap-1 rounded-lg border p-1">
      {opts.map((o) => (
        <button
          key={o.label}
          type="button"
          role="radio"
          aria-checked={value === o.v}
          onClick={() => onChange(value === o.v && allowUnset ? null : o.v)}
          className={cn("min-w-14 rounded-md px-3 py-1 text-sm hover:bg-muted", value === o.v && "bg-primary text-primary-foreground hover:bg-primary")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function YesNoField<T extends FieldValues>({ control, name, label, hint, allowUnset = true }: { control: Control<T>; name: FieldPath<T>; label: React.ReactNode; hint?: string; allowUnset?: boolean }) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <div className="flex flex-wrap items-center justify-between gap-2 py-1">
          <div>
            <div className="text-sm">{label}</div>
            {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
            {fieldState.error && <div role="alert" className="text-xs text-destructive">{fieldState.error.message}</div>}
          </div>
          <YesNoInput value={field.value} onChange={field.onChange} allowUnset={allowUnset} />
        </div>
      )}
    />
  );
}

export function ChipsInput({ options, value, onChange }: { options: readonly { value: string; label: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}
            className={cn("rounded-full border px-3 py-1 text-xs hover:bg-muted", on && "border-primary bg-primary text-primary-foreground hover:bg-primary")}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function ChipsField<T extends FieldValues>({ control, name, label, options, hint }: { control: Control<T>; name: FieldPath<T>; label: React.ReactNode; options: readonly { value: string; label: string }[]; hint?: string }) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field label={label} hint={hint} error={fieldState.error?.message}>
          <ChipsInput options={options} value={field.value ?? []} onChange={field.onChange} />
        </Field>
      )}
    />
  );
}

/** Numeric input where an empty box means null (not 0). */
export function NumberField<T extends FieldValues>({ control, name, label, hint, min, max, step = 1, suffix, placeholder }: { control: Control<T>; name: FieldPath<T>; label: React.ReactNode; hint?: string; min?: number; max?: number; step?: number; suffix?: string; placeholder?: string }) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field label={label} htmlFor={name} hint={hint} error={fieldState.error?.message}>
          <div className="flex items-center gap-2">
            <TextInput
              id={name}
              type="number"
              inputMode={step < 1 ? "decimal" : "numeric"}
              min={min}
              max={max}
              step={step}
              placeholder={placeholder}
              value={field.value ?? ""}
              aria-invalid={!!fieldState.error}
              onChange={(e) => field.onChange(e.target.value === "" ? null : Number(e.target.value))}
              onBlur={field.onBlur}
            />
            {suffix && <span className="shrink-0 text-sm text-muted-foreground">{suffix}</span>}
          </div>
        </Field>
      )}
    />
  );
}

export function SwitchRow({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg py-1.5">
      <span>
        <span className="block text-sm">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
      <span className="relative inline-flex shrink-0 items-center">
        <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span aria-hidden className="h-5 w-9 rounded-full bg-input transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring" />
        <span aria-hidden className="absolute left-0.5 size-4 rounded-full bg-card shadow transition-transform peer-checked:translate-x-4" />
      </span>
    </label>
  );
}

export function FormSection({ title, description, children }: { title: string; description?: React.ReactNode; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4 rounded-xl border bg-card p-4 shadow-card sm:p-5">
      <legend className="sr-only">{title}</legend>
      <div className="space-y-0.5">
        <h2 className="font-semibold tracking-tight">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </fieldset>
  );
}

/** "More details" disclosure for quick forms: essentials first, advanced fields on request. */
export function MoreFields({ children, label = "More details", defaultOpen = false }: { children: React.ReactNode; label?: string; defaultOpen?: boolean }) {
  return (
    <details className="group rounded-xl border bg-card" open={defaultOpen}>
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium select-none">
        {label}
        <span className="text-xs text-muted-foreground group-open:hidden">optional</span>
      </summary>
      <div className="space-y-5 border-t p-4">{children}</div>
    </details>
  );
}

/** Small "?" tooltip for unfamiliar measurements. */
export function Help({ children }: { children: React.ReactNode }) {
  return (
    <span className="group relative ml-1 inline-flex align-middle">
      <span tabIndex={0} aria-label="Explanation" className="inline-flex size-4 cursor-help items-center justify-center rounded-full border text-[10px] text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">?</span>
      <span role="tooltip" className="pointer-events-none invisible absolute bottom-full left-1/2 z-50 mb-1.5 w-64 -translate-x-1/2 rounded-md border bg-popover px-2.5 py-1.5 text-xs font-normal text-popover-foreground opacity-0 shadow-md transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
        {children}
      </span>
    </span>
  );
}
