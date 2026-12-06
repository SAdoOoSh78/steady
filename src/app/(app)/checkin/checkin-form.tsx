"use client";

import { useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { AlertCircle, Check, CloudUpload, Loader2 } from "lucide-react";
import { saveCheckin } from "@/app/actions/records";
import { checkinSchema, type CheckinInput } from "@/lib/validation";
import { formatMinutes, minutesBetweenTimes } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, FormSection, Help, NumberField, ScaleField, SwitchRow, TextArea, TextInput, YesNoField } from "@/components/form-controls";
import { TemplatePicker } from "@/components/template-picker";
import type { Template } from "@/lib/types";

/** Routine fields a check-in template or "copy yesterday" may fill. Feelings and consumption are never copied. */
const ROUTINE_FIELDS = ["bedtime", "wake_time", "sleep_duration", "study_hours", "work_hours", "exercise_minutes", "social_interaction_minutes", "household_minutes", "household_done"] as const;

const SECTIONS: { id: string; label: string; fields: (keyof CheckinInput)[] }[] = [
  { id: "ci-consumption", label: "Consumption", fields: ["consumed"] },
  { id: "ci-urges", label: "Urges", fields: ["urge_score", "urge_enter_world", "urge_difficulty_resisting", "urge_emotional_comfort", "urge_prolonged_immersion"] },
  { id: "ci-thoughts", label: "Thoughts", fields: ["thought_frequency", "intrusive_thought_score", "thought_redirect_difficulty", "thought_interference", "thoughts_interrupted"] },
  { id: "ci-mood", label: "Mood", fields: ["happiness", "sadness", "loneliness", "boredom", "stress", "anxiety", "emotional_emptiness", "satisfaction", "motivation", "concentration", "fatigue", "consumption_distress"] },
  { id: "ci-sleep", label: "Sleep", fields: ["bedtime", "wake_time", "sleep_duration", "sleep_quality", "consumption_delayed_bedtime", "thoughts_affected_sleep"] },
  { id: "ci-functioning", label: "Functioning", fields: ["study_hours", "work_hours", "exercise_minutes", "social_interaction_minutes", "household_minutes", "important_tasks_completed", "tasks_postponed", "household_done", "interfered_commitments"] },
];

export interface PlannerTotals { study_hours: number; work_hours: number; exercise_minutes: number; household_minutes: number; social_interaction_minutes: number }

type AutoState = { status: "idle" | "pending" | "saving" | "saved" | "error"; at?: number; message?: string };

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">{children}</div>;
}

export function CheckinForm({ initial, fromSessions, isNew, templates = [], yesterday, planner }: { initial: CheckinInput; fromSessions: { count: number; minutes: number }; isNew: boolean; templates?: Template[]; yesterday?: Partial<CheckinInput> | null; planner?: PlannerTotals | null }) {
  const { control, register, handleSubmit, setValue, getValues, reset, formState: { errors, isDirty } } = useForm<CheckinInput>({ resolver: zodResolver(checkinSchema), defaultValues: initial });
  const values = useWatch({ control });
  const [auto, setAuto] = useState<AutoState>({ status: isNew ? "idle" : "saved" });
  const [existsNow, setExistsNow] = useState(!isNew);

  const persist = async (v: CheckinInput, manual: boolean) => {
    setAuto({ status: "saving" });
    const res = await saveCheckin(v);
    if (!res.ok) {
      setAuto({ status: "error", message: res.error });
      if (manual) toast.error(res.error);
      return;
    }
    reset(getValues(), { keepValues: true });
    setExistsNow(true);
    setAuto({ status: "saved", at: Date.now() });
    if (manual) toast.success("Check-in saved");
  };

  // Autosave: about a second after the last change, if the answers are valid.
  useEffect(() => {
    if (!isDirty) return;
    const t = setTimeout(() => {
      const parsed = checkinSchema.safeParse(getValues());
      if (!parsed.success) {
        const first = parsed.error.issues[0];
        setAuto({ status: "error", message: `${String(first?.path.join(".") ?? "Answer")}: ${first?.message ?? "invalid"}` });
        return;
      }
      void persist(parsed.data, false);
    }, 1100);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, isDirty]);

  const fill = (p: Record<string, unknown>, what: string) => {
    let n = 0;
    for (const k of ROUTINE_FIELDS) if (p[k] !== undefined && p[k] !== null) { setValue(k, p[k] as never, { shouldDirty: true }); n++; }
    toast.success(n ? `${what}: ${n} field(s) filled` : `${what}: nothing to fill`);
  };

  // Fill sleep duration from bed/wake times when both are set and duration is empty.
  const [bedtime, wake, consumed] = [values.bedtime, values.wake_time, values.consumed];
  useEffect(() => {
    if (bedtime && wake && getValues("sleep_duration") == null) setValue("sleep_duration", minutesBetweenTimes(bedtime, wake), { shouldDirty: true });
  }, [bedtime, wake, getValues, setValue]);

  const answered = (f: (keyof CheckinInput)[]) => f.filter((k) => values[k] !== null && values[k] !== undefined && values[k] !== "").length;

  return (
    <form noValidate className="space-y-5 pb-4" onSubmit={handleSubmit((v) => persist(v, true))}>
      <nav aria-label="Check-in sections" className="sticky top-14 z-20 -mx-1 flex gap-1.5 overflow-x-auto bg-background/90 px-1 py-2 backdrop-blur lg:top-0">
        {SECTIONS.map((s) => {
          const n = answered(s.fields);
          const done = n === s.fields.length;
          return (
            <a key={s.id} href={`#${s.id}`} className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs transition-colors hover:border-primary/50", done && "border-primary/40 text-primary")}>
              {done && <Check className="size-3" aria-hidden />}
              {s.label}
              <span className="tabular text-muted-foreground">{n}/{s.fields.length}</span>
            </a>
          );
        })}
      </nav>

      <TemplatePicker kind="checkin" templates={templates} onApply={(p) => fill(p, "Template")}
        current={() => Object.fromEntries(ROUTINE_FIELDS.map((k) => [k, getValues(k)]))}
        extra={<>
          {yesterday && <Button type="button" size="sm" variant="ghost" onClick={() => fill(yesterday as Record<string, unknown>, "Copied from yesterday")}>Copy yesterday&apos;s routine</Button>}
          {planner && <Button type="button" size="sm" variant="ghost" onClick={() => fill(planner as unknown as Record<string, unknown>, "From the planner")}>Use planner totals</Button>}
        </>}
      />

      <div id="ci-consumption" className="scroll-mt-28">
        <FormSection title="Consumption today" description={fromSessions.count ? `Filled from ${fromSessions.count} recorded session(s), ${formatMinutes(fromSessions.minutes)} in total. Adjust if something was not recorded.` : "No sessions recorded for this date."}>
          <Controller control={control} name="consumed" render={({ field }) => <SwitchRow label="Did I watch femdom pornography today?" checked={field.value} onChange={field.onChange} />} />
          {consumed && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Controller control={control} name="session_count" render={({ field }) => (
                  <Field label="Number of sessions" htmlFor="session_count"><TextInput id="session_count" type="number" min={0} max={50} value={field.value} onChange={(e) => field.onChange(Number(e.target.value || 0))} /></Field>
                )} />
                <Controller control={control} name="total_consumption_minutes" render={({ field }) => (
                  <Field label="Total consumption (minutes)" htmlFor="total_consumption_minutes" hint={formatMinutes(field.value)}><TextInput id="total_consumption_minutes" type="number" min={0} max={1440} value={field.value} onChange={(e) => field.onChange(Number(e.target.value || 0))} /></Field>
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
      </div>

      <div id="ci-urges" className="scroll-mt-28">
        <FormSection title="Urges" description="0 = none, 10 = extremely strong. Skip any you'd rather not answer.">
          <Grid>
            <ScaleField control={control} name="urge_score" label="Sexual urges" />
            <ScaleField control={control} name="urge_enter_world" label="Desire to enter the femdom world" />
            <ScaleField control={control} name="urge_difficulty_resisting" label="Difficulty resisting" />
            <ScaleField control={control} name="urge_emotional_comfort" label="Desire for emotional comfort through femdom" />
            <ScaleField control={control} name="urge_prolonged_immersion" label="Desire for prolonged immersion" />
          </Grid>
        </FormSection>
      </div>

      <div id="ci-thoughts" className="scroll-mt-28">
        <FormSection title="Intrusive thoughts">
          <Grid>
            <ScaleField control={control} name="thought_frequency" label="How often did thoughts come up?" low="Never" high="Constantly" />
            <ScaleField control={control} name="intrusive_thought_score" label="Intensity of the thoughts" />
            <ScaleField control={control} name="thought_redirect_difficulty" label="Difficulty redirecting attention" />
            <ScaleField control={control} name="thought_interference" label="Interference with other activities" />
            <NumberField control={control} name="thought_duration_minutes" label={<>Duration of the thoughts<Help>Roughly how much of the day the thoughts took up, in total.</Help></>} suffix="min" min={0} max={1440} />
            <NumberField control={control} name="thought_next_session_minutes" label="Time spent thinking about the next session" suffix="min" min={0} max={1440} />
          </Grid>
          <YesNoField control={control} name="thoughts_interrupted" label="Did thoughts interrupt other activities?" />
        </FormSection>
      </div>

      <div id="ci-mood" className="scroll-mt-28">
        <FormSection title="Mood" description="0 = not at all, 10 = extremely.">
          <Grid>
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
          </Grid>
        </FormSection>
      </div>

      <div id="ci-sleep" className="scroll-mt-28">
        <FormSection title="Sleep" description="The night before this date.">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Bedtime" htmlFor="bedtime" error={errors.bedtime?.message}><TextInput id="bedtime" type="time" {...register("bedtime", { setValueAs: (v) => (v ? v : null) })} /></Field>
            <Field label="Wake-up time" htmlFor="wake_time" error={errors.wake_time?.message}><TextInput id="wake_time" type="time" {...register("wake_time", { setValueAs: (v) => (v ? v : null) })} /></Field>
            <NumberField control={control} name="sleep_duration" label="Total sleep" suffix="min" min={0} max={1440} hint={values.sleep_duration ? formatMinutes(values.sleep_duration) : "Filled from the times; adjust for time awake."} />
          </div>
          <Grid>
            <ScaleField control={control} name="sleep_quality" label="Sleep quality" low="Very poor" high="Excellent" />
            <div className="space-y-1">
              <YesNoField control={control} name="consumption_delayed_bedtime" label="Did consumption delay bedtime?" />
              <YesNoField control={control} name="thoughts_affected_sleep" label="Did thoughts affect sleep?" />
            </div>
          </Grid>
        </FormSection>
      </div>

      <div id="ci-functioning" className="scroll-mt-28">
        <FormSection title="Functioning">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <NumberField control={control} name="study_hours" label="Study" suffix="h" min={0} max={24} step={0.5} />
            <NumberField control={control} name="work_hours" label="Work" suffix="h" min={0} max={24} step={0.5} />
            <NumberField control={control} name="exercise_minutes" label="Exercise" suffix="min" min={0} max={1440} />
            <NumberField control={control} name="social_interaction_minutes" label="Social" suffix="min" min={0} max={1440} />
            <NumberField control={control} name="household_minutes" label="Household" suffix="min" min={0} max={1440} />
            <NumberField control={control} name="important_tasks_completed" label="Important tasks done" min={0} max={100} />
            <NumberField control={control} name="tasks_postponed" label="Tasks postponed (femdom)" min={0} max={100} />
          </div>
          <div className="grid gap-x-8 md:grid-cols-2">
            <YesNoField control={control} name="household_done" label="Household responsibilities done?" />
            <YesNoField control={control} name="interfered_commitments" label="Did consumption interfere with commitments?" />
          </div>
          <Field label="Notes" htmlFor="functional_notes" hint="Optional, non-explicit."><TextArea id="functional_notes" maxLength={4000} rows={2} {...register("functional_notes")} /></Field>
        </FormSection>
      </div>

      <div className="sticky bottom-20 z-20 flex items-center justify-between gap-3 rounded-xl border bg-card/95 px-4 py-2.5 shadow-lg backdrop-blur lg:bottom-4" aria-live="polite">
        <span className={cn("inline-flex items-center gap-2 text-sm", auto.status === "error" ? "text-destructive" : "text-muted-foreground")}>
          {auto.status === "saving" ? <><Loader2 className="size-4 animate-spin" aria-hidden /> Saving…</>
            : auto.status === "error" ? <><AlertCircle className="size-4" aria-hidden /> Not saved: {auto.message}</>
            : isDirty ? <><CloudUpload className="size-4" aria-hidden /> Changes will save automatically</>
            : existsNow ? <><Check className="size-4 text-[color:var(--status-good)]" aria-hidden /> All changes saved</>
            : <>Answers save automatically as you go.</>}
        </span>
        <Button type="submit" size="sm" variant={isDirty || auto.status === "error" ? "default" : "outline"} disabled={auto.status === "saving"}>
          {existsNow ? "Save now" : "Save check-in"}
        </Button>
      </div>
    </form>
  );
}
