"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { saveCheckin } from "@/app/actions/records";
import { checkinSchema, type CheckinInput } from "@/lib/validation";
import { formatMinutes, minutesBetweenTimes } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Field, FormSection, Help, NumberField, ScaleField, SwitchRow, TextArea, TextInput, YesNoField } from "@/components/form-controls";
import { TemplatePicker } from "@/components/template-picker";
import type { Template } from "@/lib/types";

/** Routine fields a check-in template or "copy yesterday" may fill. Feelings and consumption are never copied. */
const ROUTINE_FIELDS = ["bedtime", "wake_time", "sleep_duration", "study_hours", "work_hours", "exercise_minutes", "social_interaction_minutes", "household_minutes", "household_done"] as const;

export interface PlannerTotals { study_hours: number; work_hours: number; exercise_minutes: number; household_minutes: number; social_interaction_minutes: number }

export function CheckinForm({ initial, fromSessions, isNew, templates = [], yesterday, planner }: { initial: CheckinInput; fromSessions: { count: number; minutes: number }; isNew: boolean; templates?: Template[]; yesterday?: Partial<CheckinInput> | null; planner?: PlannerTotals | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const { control, register, handleSubmit, setValue, getValues, formState: { errors } } = useForm<CheckinInput>({ resolver: zodResolver(checkinSchema), defaultValues: initial });
  const [bedtime, wake, consumed] = useWatch({ control, name: ["bedtime", "wake_time", "consumed"] });

  const fill = (p: Record<string, unknown>, what: string) => {
    let n = 0;
    for (const k of ROUTINE_FIELDS) if (p[k] !== undefined && p[k] !== null) { setValue(k, p[k] as never, { shouldDirty: true }); n++; }
    toast.success(n ? `${what}: ${n} field(s) filled — check them before saving` : `${what}: nothing to fill`);
  };

  // Fill sleep duration from bed/wake times when both are set and duration is empty.
  useEffect(() => {
    if (bedtime && wake && getValues("sleep_duration") == null) setValue("sleep_duration", minutesBetweenTimes(bedtime, wake));
  }, [bedtime, wake, getValues, setValue]);

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={handleSubmit((v) =>
        start(async () => {
          const res = await saveCheckin(v);
          if (!res.ok) return void toast.error(res.error);
          toast.success("Check-in saved");
          router.refresh();
        }),
      )}
    >
      <TemplatePicker kind="checkin" templates={templates} onApply={(p) => fill(p, "Template")}
        current={() => Object.fromEntries(ROUTINE_FIELDS.map((k) => [k, getValues(k)]))}
        extra={<>
          {yesterday && <Button type="button" size="sm" variant="ghost" onClick={() => fill(yesterday as Record<string, unknown>, "Copied from yesterday")}>Copy yesterday&apos;s routine</Button>}
          {planner && <Button type="button" size="sm" variant="ghost" onClick={() => fill(planner as unknown as Record<string, unknown>, "From the planner")}>Use planner totals</Button>}
        </>}
      />

      <FormSection title="Consumption today" description={fromSessions.count ? `Filled from ${fromSessions.count} recorded session(s), ${formatMinutes(fromSessions.minutes)} in total. Adjust if something was not recorded.` : "No sessions recorded for this date."}>
        <Controller control={control} name="consumed" render={({ field }) => <SwitchRow label="Did I watch femdom pornography today?" checked={field.value} onChange={field.onChange} />} />
        {consumed && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Controller control={control} name="session_count" render={({ field }) => (
                <Field label="Number of sessions" htmlFor="session_count"><TextInput id="session_count" type="number" min={0} max={50} value={field.value} onChange={(e) => field.onChange(Number(e.target.value || 0))} /></Field>
              )} />
              <Controller control={control} name="total_consumption_minutes" render={({ field }) => (
                <Field label="Total consumption" htmlFor="total_consumption_minutes" hint={formatMinutes(field.value)}><TextInput id="total_consumption_minutes" type="number" min={0} max={1440} value={field.value} onChange={(e) => field.onChange(Number(e.target.value || 0))} /></Field>
              )} />
            </div>
            <div className="grid gap-x-6 sm:grid-cols-3">
              <Controller control={control} name="masturbated" render={({ field }) => <SwitchRow label="Masturbated" checked={field.value} onChange={field.onChange} />} />
              <Controller control={control} name="orgasmed" render={({ field }) => <SwitchRow label="Orgasm" checked={field.value} onChange={field.onChange} />} />
              <Controller control={control} name="gooned" render={({ field }) => <SwitchRow label="Gooning without orgasm" checked={field.value} onChange={field.onChange} />} />
            </div>
          </>
        )}
      </FormSection>

      <FormSection title="Urges" description="0 = none, 10 = extremely strong. Leave a scale untouched if you'd rather not answer.">
        <ScaleField control={control} name="urge_score" label="Sexual urges" />
        <ScaleField control={control} name="urge_enter_world" label="Desire to enter the femdom world" />
        <ScaleField control={control} name="urge_difficulty_resisting" label="Difficulty resisting" />
        <ScaleField control={control} name="urge_emotional_comfort" label="Desire for emotional comfort through femdom" />
        <ScaleField control={control} name="urge_prolonged_immersion" label="Desire for prolonged immersion" />
      </FormSection>

      <FormSection title="Intrusive thoughts">
        <ScaleField control={control} name="thought_frequency" label="How often did thoughts about femdom come up?" low="Never" high="Constantly" />
        <ScaleField control={control} name="intrusive_thought_score" label="Intensity of the thoughts" />
        <ScaleField control={control} name="thought_redirect_difficulty" label="Difficulty redirecting attention" />
        <ScaleField control={control} name="thought_interference" label="Interference with other activities" />
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField control={control} name="thought_duration_minutes" label={<>Duration of the thoughts<Help>Roughly how much of the day the thoughts took up, in total.</Help></>} suffix="min" min={0} max={1440} />
          <NumberField control={control} name="thought_next_session_minutes" label="Time spent thinking about the next session" suffix="min" min={0} max={1440} />
        </div>
        <YesNoField control={control} name="thoughts_interrupted" label="Did thoughts interrupt other activities?" />
      </FormSection>

      <FormSection title="Mood" description="0 = not at all, 10 = extremely.">
        <ScaleField control={control} name="happiness" label="Happiness" />
        <ScaleField control={control} name="sadness" label="Sadness" />
        <ScaleField control={control} name="loneliness" label="Loneliness" />
        <ScaleField control={control} name="boredom" label="Boredom" />
        <ScaleField control={control} name="stress" label="Stress" />
        <ScaleField control={control} name="anxiety" label="Anxiety" />
        <ScaleField control={control} name="emotional_emptiness" label="Emotional emptiness" />
        <ScaleField control={control} name="satisfaction" label="Satisfaction" />
        <ScaleField control={control} name="motivation" label="Motivation" />
        <ScaleField control={control} name="concentration" label="Concentration today" low="Very poor" high="Excellent" />
        <ScaleField control={control} name="fatigue" label="Tiredness today" />
        <ScaleField control={control} name="consumption_distress" label={<>Distress about my consumption<Help>How much your consumption itself bothered you today. Recorded separately from mood; used only as context, never as a diagnosis.</Help></>} />
      </FormSection>

      <FormSection title="Sleep" description="The night before this date.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Bedtime" htmlFor="bedtime" error={errors.bedtime?.message}><TextInput id="bedtime" type="time" {...register("bedtime", { setValueAs: (v) => (v ? v : null) })} /></Field>
          <Field label="Wake-up time" htmlFor="wake_time" error={errors.wake_time?.message}><TextInput id="wake_time" type="time" {...register("wake_time", { setValueAs: (v) => (v ? v : null) })} /></Field>
          <NumberField control={control} name="sleep_duration" label="Total sleep" suffix="min" min={0} max={1440} hint="Filled from the times; adjust for time awake." />
        </div>
        <ScaleField control={control} name="sleep_quality" label="Sleep quality" low="Very poor" high="Excellent" />
        <YesNoField control={control} name="consumption_delayed_bedtime" label="Did consumption delay bedtime?" />
        <YesNoField control={control} name="thoughts_affected_sleep" label="Did thoughts about femdom affect sleep?" />
      </FormSection>

      <FormSection title="Functioning">
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField control={control} name="study_hours" label="Study" suffix="hours" min={0} max={24} step={0.5} />
          <NumberField control={control} name="work_hours" label="Work" suffix="hours" min={0} max={24} step={0.5} />
          <NumberField control={control} name="exercise_minutes" label="Exercise" suffix="min" min={0} max={1440} />
          <NumberField control={control} name="social_interaction_minutes" label="Social interaction" suffix="min" min={0} max={1440} />
          <NumberField control={control} name="household_minutes" label="Household responsibilities" suffix="min" min={0} max={1440} />
          <NumberField control={control} name="important_tasks_completed" label="Important tasks completed" min={0} max={100} />
          <NumberField control={control} name="tasks_postponed" label="Tasks postponed because of femdom" min={0} max={100} />
        </div>
        <YesNoField control={control} name="household_done" label="Household responsibilities done?" />
        <YesNoField control={control} name="interfered_commitments" label="Did consumption interfere with scheduled commitments?" />
        <Field label="Notes" htmlFor="functional_notes" hint="Optional, non-explicit."><TextArea id="functional_notes" maxLength={4000} rows={2} {...register("functional_notes")} /></Field>
      </FormSection>

      <Button type="submit" disabled={pending}>{pending ? "Saving…" : isNew ? "Save check-in" : "Update check-in"}</Button>
    </form>
  );
}
