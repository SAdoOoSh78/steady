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
  ChipsField, Field, FormSection, NumberField, ScaleField, SwitchRow, TextArea, TextInput, YesNoField,
} from "@/components/form-controls";

function nowHHMM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function SessionForm({ id, initial, timezoneNote }: { id: string | null; initial: SessionInput; timezoneNote: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const form = useForm<SessionInput>({ resolver: zodResolver(sessionSchema), defaultValues: initial });
  const { control, register, handleSubmit, setValue, formState: { errors } } = form;
  const [startTime, endTime, type, orgasm, intended, motivations] = useWatch({ control, name: ["start_time", "end_time", "session_type", "orgasm", "intended_duration", "motivations"] });

  const duration = startTime && endTime && startTime.slice(0, 5) !== endTime.slice(0, 5) ? minutesBetweenTimes(startTime, endTime) : null;
  const exceeded = duration != null && intended != null ? duration - intended : null;

  const onSubmit = (v: SessionInput) =>
    start(async () => {
      const res = await saveSession(id, v);
      if (!res.ok) return void toast.error(res.error);
      toast.success(id ? "Session updated" : "Session saved");
      router.push(id ? `/sessions` : `/sessions/outcome?id=${res.data.id}`);
    });

  const setType = (t: SessionInput["session_type"]) => {
    setValue("session_type", t, { shouldValidate: true });
    if (t === "orgasm") { setValue("orgasm", true); setValue("masturbation", true); }
    if (t === "gooning") { setValue("orgasm", false); setValue("orgasm_count", null); setValue("masturbation", true); }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <FormSection title="When" description={timezoneNote}>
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
        <div className="grid gap-4 sm:grid-cols-3">
          <NumberField control={control} name="intended_duration" label="Intended duration" suffix="min" min={1} max={1440} hint="Leave empty if you had no intention set." />
          <div className="rounded-lg bg-muted/50 p-3 text-sm sm:col-span-2">
            <div>Duration: <strong className="tabular">{formatMinutes(duration)}</strong> <span className="text-muted-foreground">(calculated)</span></div>
            {exceeded != null && (
              <div className="text-muted-foreground">
                {exceeded > 0 ? <>Exceeded intended duration by <strong className="text-foreground tabular">{formatMinutes(exceeded)}</strong></> : "Within intended duration"}
              </div>
            )}
          </div>
        </div>
      </FormSection>

      <FormSection title="Session type">
        <div role="radiogroup" className="grid gap-2 sm:grid-cols-3">
          {SESSION_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={type === t.value}
              onClick={() => setType(t.value)}
              className={cn("rounded-lg border p-3 text-left hover:bg-muted", type === t.value && "border-primary ring-2 ring-primary/30")}
            >
              <div className="text-sm font-medium">{t.label}</div>
              <div className="text-xs text-muted-foreground">{t.description}</div>
            </button>
          ))}
        </div>
        <div className="grid gap-x-6 sm:grid-cols-2">
          <Controller control={control} name="masturbation" render={({ field }) => <SwitchRow label="Masturbation" checked={field.value} onChange={field.onChange} />} />
          <Controller control={control} name="orgasm" render={({ field }) => (
            <SwitchRow label="Orgasm" hint={type !== "other" ? "Set by the session type" : undefined} checked={field.value} onChange={(v) => { if (type === "other") field.onChange(v); }} />
          )} />
        </div>
        {errors.orgasm && <p role="alert" className="text-xs text-destructive">{errors.orgasm.message}</p>}
        {orgasm && <div className="max-w-48"><NumberField control={control} name="orgasm_count" label="Number of orgasms" min={0} max={20} hint="Optional" /></div>}
      </FormSection>

      <FormSection title="Before the session">
        <ScaleField control={control} name="urge_before" label="Urge before the session" />
        <ScaleField control={control} name="arousal_before" label="Sexual arousal before the session" />
        <ChipsField control={control} name="motivations" label="What motivated this session?" options={MOTIVATIONS} hint="Choose all that apply." />
        {motivations?.includes("other") && (
          <Field label="Other motivation" htmlFor="motivation_other" error={errors.motivation_other?.message}>
            <TextInput id="motivation_other" maxLength={200} {...register("motivation_other")} />
          </Field>
        )}
        <YesNoField control={control} name="planned" label="Was this session planned in advance?" hint="Used for the 'unintended consumption' part of the control score." />
      </FormSection>

      <FormSection title="Stopping and control">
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
      </FormSection>

      <FormSection title="Notes" description="Optional. Keep notes non-explicit: no links, titles or descriptions of content.">
        <TextArea aria-label="Notes" maxLength={4000} rows={3} {...register("notes")} />
      </FormSection>

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : id ? "Save changes" : "Save session"}</Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
      </div>
    </form>
  );
}
