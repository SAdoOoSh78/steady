"use client";

import { useEffect, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { deleteGoal, saveGoal, setGoalActive } from "@/app/actions/settings";
import { goalSchema, type GoalInput } from "@/lib/validation";
import { GOAL_TEMPLATES, GOAL_TYPES, WEEKDAYS } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, FormSection, NativeSelect, NumberField, TextInput } from "@/components/form-controls";
import { TemplatePicker } from "@/components/template-picker";
import type { Goal, GoalMode, Template } from "@/lib/types";

/** Which built-in templates fit each goal mode (all remain available). */
const MODE_HINT: Record<GoalMode, string> = {
  track_only: "You chose to track without a target. Goals are optional; add one only if you want to.",
  reduce_gradually: "Gradual reduction: a weekly target that you lower step by step works well (see Tools for a suggested next step).",
  controlled_limit: "Controlled consumption: a session or daily time limit, and protecting your bedtime.",
  non_consumption_days: "Non-consumption days: choose weekdays, or alternate days.",
  temporary_break: "A temporary break: choose the start and end date.",
  abstinence: "Working toward abstinence: a break period you can extend, plus protected commitments.",
};

export function GoalForm({ today, editing, onDone, templates = [], mode }: { today: string; editing?: Goal | null; onDone?: () => void; templates?: Template[]; mode: GoalMode }) {
  const [pending, start] = useTransition();
  const empty: GoalInput = { goal_type: mode === "temporary_break" || mode === "abstinence" ? "break_period" : mode === "non_consumption_days" ? "non_consumption_days" : mode === "reduce_gradually" ? "weekly_minutes" : "max_daily_minutes", target_value: null, config: {}, label: null, start_date: today, end_date: null, active: true };
  const { control, register, handleSubmit, reset, setValue, getValues, formState: { errors } } = useForm<GoalInput>({ resolver: zodResolver(goalSchema), defaultValues: empty });
  const [type, config] = useWatch({ control, name: ["goal_type", "config"] });
  const meta = GOAL_TYPES.find((g) => g.value === type)!;

  useEffect(() => {
    if (editing) reset({ goal_type: editing.goal_type, target_value: editing.target_value == null ? null : Number(editing.target_value), config: editing.config as GoalInput["config"], label: editing.label, start_date: editing.start_date, end_date: editing.end_date, active: editing.active });
  }, [editing, reset]);

  const submit = (v: GoalInput) => start(async () => {
    const res = await saveGoal(editing?.id ?? null, v);
    if (!res.ok) return void toast.error(res.error);
    toast.success(editing ? "Goal updated" : "Goal added");
    reset(empty);
    onDone?.();
  });

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{MODE_HINT[mode]}</p>
      <TemplatePicker kind="goal" templates={templates} onApply={(p) => reset({ ...empty, ...(p as Partial<GoalInput>), start_date: today })} current={() => { const v = getValues(); return { goal_type: v.goal_type, target_value: v.target_value, config: v.config, label: v.label }; }} />
      <FormSection title="Templates" description="Based on your own earlier experiments. Editable, never imposed: choosing one fills the form below.">
        <div className="grid gap-2 sm:grid-cols-3">
          {GOAL_TEMPLATES.map((t) => (
            <button key={t.name} type="button" className="rounded-lg border p-3 text-left hover:bg-muted"
              onClick={() => reset({ ...empty, ...t.goal, config: t.goal.config as GoalInput["config"] })}>
              <div className="text-sm font-medium">{t.name}</div>
              <div className="text-xs text-muted-foreground">{t.description}</div>
            </button>
          ))}
        </div>
      </FormSection>

      <form noValidate onSubmit={handleSubmit(submit)}>
        <FormSection title={editing ? "Edit goal" : "New goal"}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type" htmlFor="goal_type" hint={meta.help}>
              <NativeSelect id="goal_type" {...register("goal_type", { onChange: () => setValue("config", {}) })}>
                {GOAL_TYPES.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
              </NativeSelect>
            </Field>
            {["max_session_minutes", "max_daily_minutes", "weekly_minutes", "weekly_days"].includes(type) && (
              <NumberField control={control} name="target_value" label="Target" suffix={meta.unit} min={1} max={type === "weekly_days" ? 7 : 10080} />
            )}
            {type === "sleep_protection" && (
              <Field label="Protect sleep from" htmlFor="ptime" error={errors.config?.message}>
                <TextInput id="ptime" type="time" value={config?.time ?? ""} onChange={(e) => setValue("config", { time: e.target.value || undefined }, { shouldValidate: true })} />
              </Field>
            )}
          </div>
          {type === "non_consumption_days" && (
            <Controller control={control} name="config" render={({ field, fieldState }) => (
              <Field label="Which days?" error={fieldState.error?.message}>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" aria-pressed={!!field.value?.alternate} onClick={() => field.onChange(field.value?.alternate ? {} : { alternate: true })}
                    className={cn("rounded-full border px-3 py-1 text-xs", field.value?.alternate && "border-primary bg-primary text-primary-foreground")}>Alternating days</button>
                  {WEEKDAYS.map((d, i) => {
                    const on = field.value?.weekdays?.includes(i);
                    return (
                      <button key={d} type="button" aria-pressed={!!on} disabled={!!field.value?.alternate}
                        onClick={() => { const w = field.value?.weekdays ?? []; field.onChange({ weekdays: on ? w.filter((x) => x !== i) : [...w, i].sort() }); }}
                        className={cn("rounded-full border px-3 py-1 text-xs disabled:opacity-40", on && "border-primary bg-primary text-primary-foreground")}>{d}</button>
                    );
                  })}
                </div>
              </Field>
            )} />
          )}
          <Field label={type === "protected_commitment" ? "Commitment" : "Label (optional)"} htmlFor="label" error={errors.label?.message} hint={type === "protected_commitment" ? "e.g. 2 hours of study before any consumption" : undefined}>
            <TextInput id="label" maxLength={200} {...register("label", { setValueAs: (v) => (v ? v : null) })} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start date" htmlFor="start_date" error={errors.start_date?.message}><TextInput id="start_date" type="date" {...register("start_date")} /></Field>
            <Field label="End date (optional)" htmlFor="end_date" error={errors.end_date?.message}><TextInput id="end_date" type="date" {...register("end_date", { setValueAs: (v) => (v ? v : null) })} /></Field>
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={pending}>{pending ? "Saving…" : editing ? "Save changes" : "Add goal"}</Button>
            {editing && <Button type="button" variant="outline" onClick={() => { reset(empty); onDone?.(); }}>Cancel</Button>}
          </div>
        </FormSection>
      </form>
    </div>
  );
}

export function GoalActions({ id, active, onEdit }: { id: string; active: boolean; onEdit?: () => void }) {
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => {
    const r = await fn();
    if (!r.ok) toast.error(r.error ?? "Failed");
  });
  return (
    <span className="flex gap-1">
      {onEdit && <Button size="sm" variant="outline" onClick={onEdit}>Edit</Button>}
      <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => setGoalActive(id, !active))}>{active ? "Pause" : "Resume"}</Button>
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => deleteGoal(id))}>Remove</Button>
    </span>
  );
}
