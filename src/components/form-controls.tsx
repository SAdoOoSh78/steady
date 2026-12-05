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

/** 0–10 scale as eleven buttons. Starts unanswered (null); tap the selected value again to clear. */
export function ScaleInput({ value, onChange, id, invalid, low = "Not at all", high = "Extremely", disabled }: { value: number | null | undefined; onChange: (v: number | null) => void; id?: string; invalid?: boolean; low?: string; high?: string; disabled?: boolean }) {
  return (
    <div id={id}>
      <div role="radiogroup" aria-invalid={invalid || undefined} className="grid grid-cols-11 gap-1">
        {Array.from({ length: 11 }, (_, i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={value === i}
            disabled={disabled}
            onClick={() => onChange(value === i ? null : i)}
            className={cn(
              "h-9 rounded-md border text-sm tabular transition-colors hover:bg-muted",
              value === i && "border-primary bg-primary text-primary-foreground hover:bg-primary",
              invalid && value == null && "border-destructive/60",
            )}
          >
            {i}
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
        <span>{low}</span>
        <span>{value == null ? "not answered" : ""}</span>
        <span>{high}</span>
      </div>
    </div>
  );
}

export function ScaleField<T extends FieldValues>({ control, name, label, hint, low, high, required }: { control: Control<T>; name: FieldPath<T>; label: React.ReactNode; hint?: string; low?: string; high?: string; required?: boolean }) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field label={<>{label}{required && <span className="text-muted-foreground"> *</span>}</>} hint={hint} error={fieldState.error?.message}>
          <ScaleInput value={field.value} onChange={field.onChange} invalid={!!fieldState.error} low={low} high={high} />
        </Field>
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
    <label className="flex cursor-pointer items-start justify-between gap-4 py-1.5">
      <span>
        <span className="block text-sm">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
      <input type="checkbox" className="mt-1 size-4 accent-[color:var(--primary)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function FormSection({ title, description, children }: { title: string; description?: React.ReactNode; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
      <legend className="sr-only">{title}</legend>
      <div className="space-y-0.5">
        <h2 className="font-medium">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </fieldset>
  );
}
