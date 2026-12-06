"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { saveSession } from "@/app/actions/records";
import { sessionSchema, type SessionInput } from "@/lib/validation";
import { MOTIVATIONS, SESSION_TYPES } from "@/lib/domain";
import { formatMinutes, minutesBetweenTimes } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  ChipsField, Field, FormSection, Help, MoreFields, NumberField, ScaleField, SwitchRow, TextArea, TextInput, YesNoField,
} from "@/components/form-controls";
import { TemplatePicker } from "@/components/template-picker";
import type { Template } from "@/lib/types";

function nowHHMM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Fields a session template may fill (never date, times or notes). */
const TEMPLATE_FIELDS = ["session_type", "masturbation", "orgasm", "intended_duration", "max_duration", "motivations", "planned"] as const;

export function SessionForm({ id, initial, timezoneNote, templates = [], activityId = null, plannedNote, onSaved, onCancel }: {
  id: string | null;
  initial: SessionInput;
  timezoneNote: string;
  templates?: Template[];
  /** Planned block being recorded; it is linked to the saved session. */
  activityId?: string | null;
  plannedNote?: string;
  /** When given (e.g. in a side panel), called after saving instead of navigating away. */
  onSaved?: (id: string) => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const form = useForm<SessionInput>({ resolver: zodResolver(sessionSchema), defaultValues: initial });
  const { control, register, handleSubmit, setValue, getValues, formState: { errors } } = form;
  const [startTime, endTime, type, orgasm, intended, maxDuration, motivations] = useWatch({ control, name: ["start_time", "end_time", "session_type", "orgasm", "intended_duration", "max_duration", "motivations"] });

  const duration = startTime && endTime && startTime.slice(0, 5) !== endTime.slice(0, 5) ? minutesBetweenTimes(startTime, endTime) : null;
  const exceeded = duration != null && intended != null ? duration - intended : null;
  const overMax = duration != null && maxDuration != null ? duration - maxDuration : null;

  const onSubmit = (v: SessionInput) =>
    start(async () => {
      const res = await saveSession(id, v, activityId);
      if (!res.ok) return void toast.error(res.error);
      toast.success(id ? "Session updated" : activityId ? "Session recorded and linked to your plan" : "Session saved");
      if (onSaved) onSaved(res.data.id);
      else router.push(id ? `/sessions` : `/sessions/outcome?id=${res.data.id}`);
    });

  const setType = (t: SessionInput["session_type"]) => {
    setValue("session_type", t, { shouldValidate: true });
    if (t === "orgasm") { setValue("orgasm", true); setValue("masturbation", true); }
    if (t === "gooning") { setValue("orgasm", false); setValue("orgasm_count", null); setValue("masturbation", true); }
  };

  /** "It just ended and lasted N minutes": fills date, start and end in one tap. */
  const justEnded = (mins: number) => {
    const end = new Date();
    const start = new Date(end.getTime() - mins * 60000);
    const hm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    setValue("session_date", iso(start), { shouldValidate: true });
    setValue("start_time", hm(start), { shouldValidate: true });
    setValue("end_time", hm(end), { shouldValidate: true });
  };

  const applyTemplate = (p: Record<string, unknown>) => {
    for (const k of TEMPLATE_FIELDS) if (k in p) setValue(k, p[k] as never, { shouldValidate: true });
    if (typeof p.session_type === "string") setType(p.session_type as SessionInput["session_type"]);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      {!id && <TemplatePicker kind="session" templates={templates} onApply={applyTemplate} current={() => Object.fromEntries(TEMPLATE_FIELDS.map((k) => [k, getValues(k)]))} />}
      {plannedNote && <p className="rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">{plannedNote}</p>}

      <FormSection title="Essentials" description={timezoneNote}>
        {!id && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-muted-foreground">Just ended, lasted</span>
            {[15, 30, 45, 60, 90, 120, 180].map((m) => (
              <button key={m} type="button" onClick={() => justEnded(m)} className="rounded-full border bg-background px-2.5 py-1 text-xs tabular transition-colors hover:border-primary/50 hover:bg-accent">
                {m < 60 ? `${m} min` : `${m / 60} h`}
              </button>
            ))}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Date" htmlFor="session_date" error={errors.session_date?.message}>
            <TextInput id="session_date" type="date" {...register("session_date")} />
          </Field>
          <Field label="Start time" htmlFor="start_time" error={errors.start_time?.message}>
            <div className="flex gap-2">
              <TextInput id="start_time" type="time" {...register("start_time")} />
              <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => setValue("start_time", nowHHMM(), { shouldValidate: true })}>Now</Button>
            </div>
          </Field>
          <Field label="End time" htmlFor="end_time" error={errors.end_time?.message} hint="Earlier than the start time = it ended after midnight.">
            <div className="flex gap-2">
              <TextInput id="end_time" type="time" {...register("end_time")} />
              <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => setValue("end_time", nowHHMM(), { shouldValidate: true })}>Now</Button>
            </div>
          </Field>
        </div>

        <div role="radiogroup" aria-label="Session type" className="grid gap-2 sm:grid-cols-3">
          {SESSION_TYPES.map((t) => (
            <button key={t.value} type="button" role="radio" aria-checked={type === t.value} onClick={() => setType(t.value)}
              className={cn("rounded-lg border p-3 text-left transition-colors hover:bg-accent/50", type === t.value && "border-primary bg-primary/5 ring-2 ring-primary/25")}>
              <div className="text-sm font-medium">{t.label}</div>
              <div className="text-xs text-muted-foreground">{t.description}</div>
            </button>
          ))}
        </div>
        {errors.orgasm && <p role="alert" className="text-xs text-destructive">{errors.orgasm.message}</p>}

        <div className="grid gap-4 sm:grid-cols-3">
          <NumberField control={control} name="intended_duration" label={<>Intended duration<Help>How long you meant the session to last. Used to compare planned with actual time; leave empty if you had no intention.</Help></>} suffix="min" min={1} max={1440} />
          <div className="rounded-lg bg-muted/50 p-3 text-sm sm:col-span-2">
            <div>Duration: <strong className="tabular">{formatMinutes(duration)}</strong> <span className="text-muted-foreground">(calculated)</span></div>
            {exceeded != null && (
              <div className="text-muted-foreground">
                {exceeded > 0 ? <>Exceeded the intended duration by <strong className="text-foreground tabular">{formatMinutes(exceeded)}</strong></> : "Within the intended duration"}
                {overMax != null && overMax > 0 && <> · over the maximum by <strong className="text-foreground tabular">{formatMinutes(overMax)}</strong></>}
              </div>
            )}
          </div>
        </div>
        {exceeded != null && exceeded > 0 && (
          <Field label="Reflection (optional)" htmlFor="limit_reflection" hint="What made it run over? A neutral note helps you spot patterns — it is not a judgement." error={errors.limit_reflection?.message}>
            <TextArea id="limit_reflection" rows={2} maxLength={2000} {...register("limit_reflection")} />
          </Field>
        )}
      </FormSection>

      <MoreFields label="More details — orgasm, urge, motivations, stopping and control">
        <div className="grid gap-x-6 sm:grid-cols-2">
          <Controller control={control} name="masturbation" render={({ field }) => <SwitchRow label="Masturbation" checked={field.value} onChange={field.onChange} />} />
          <Controller control={control} name="orgasm" render={({ field }) => (
            <SwitchRow label="Orgasm" hint={type !== "other" ? "Set by the session type" : undefined} checked={field.value} onChange={(v) => { if (type === "other") field.onChange(v); }} />
          )} />
        </div>
        {orgasm && <div className="max-w-48"><NumberField control={control} name="orgasm_count" label="Number of orgasms" min={0} max={20} hint="Optional" /></div>}
        <div className="max-w-56"><NumberField control={control} name="max_duration" label={<>Maximum duration<Help>An optional hard upper limit, separate from the intended duration.</Help></>} suffix="min" min={1} max={1440} /></div>

        <ScaleField control={control} name="urge_before" label="Urge before the session" />
        <ScaleField control={control} name="arousal_before" label="Sexual arousal before the session" />
        <ChipsField control={control} name="motivations" label="What motivated this session?" options={MOTIVATIONS} hint="Choose all that apply." />
        {motivations?.includes("other") && (
          <Field label="Other motivation" htmlFor="motivation_other" error={errors.motivation_other?.message}>
            <TextInput id="motivation_other" maxLength={200} {...register("motivation_other")} />
          </Field>
        )}
        <YesNoField control={control} name="planned" label="Was this session planned in advance?" hint="Used for the 'unplanned consumption' part of the control score." />

        <ScaleField control={control} name="difficulty_stopping" label="Difficulty stopping" />
        <div className="grid gap-x-6 sm:grid-cols-2">
          <Controller control={control} name="lost_track_of_time" render={({ field }) => <SwitchRow label="Lost track of time" checked={field.value} onChange={field.onChange} />} />
          <Controller control={control} name="postponed_stopping" render={({ field }) => <SwitchRow label="Postponed stopping" checked={field.value} onChange={field.onChange} />} />
          <Controller control={control} name="cancelled_plans" render={({ field }) => <SwitchRow label="Cancelled plans" checked={field.value} onChange={field.onChange} />} />
          <Controller control={control} name="sacrificed_sleep" render={({ field }) => <SwitchRow label="Sacrificed sleep" checked={field.value} onChange={field.onChange} />} />
          <Controller control={control} name="postponed_study_work" render={({ field }) => <SwitchRow label="Postponed study or work" checked={field.value} onChange={field.onChange} />} />
          <Controller control={control} name="broke_commitment" render={({ field }) => <SwitchRow label="Broke a personal commitment" checked={field.value} onChange={field.onChange} />} />
        </div>
        <div className="max-w-56">
          <Controller control={control} name="stop_attempts" render={({ field, fieldState }) => (
            <Field label="Unsuccessful attempts to stop" htmlFor="stop_attempts" error={fieldState.error?.message}>
              <TextInput id="stop_attempts" type="number" min={0} max={50} value={field.value} onChange={(e) => field.onChange(e.target.value === "" ? 0 : Number(e.target.value))} />
            </Field>
          )} />
        </div>

        <Field label="Notes" htmlFor="notes" hint="Optional. Keep notes non-explicit: no links, titles or descriptions of content.">
          <TextArea id="notes" maxLength={4000} rows={3} {...register("notes")} />
        </Field>
      </MoreFields>

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : id ? "Save changes" : "Save session"}</Button>
        <Button type="button" variant="outline" onClick={() => (onCancel ? onCancel() : router.back())}>Cancel</Button>
      </div>
    </form>
  );
}
