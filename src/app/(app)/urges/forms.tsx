"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { saveThought, saveUrge } from "@/app/actions/records";
import { thoughtSchema, urgeSchema, type ThoughtInput, type UrgeInput } from "@/lib/validation";
import { TRIGGERS } from "@/lib/domain";
import { Button } from "@/components/ui/button";
import { ChipsField, Field, FormSection, MoreFields, NumberField, ScaleField, SwitchRow, TextArea, TextInput } from "@/components/form-controls";

export function UrgeForm({ id, initial, tz }: { id: string | null; initial: UrgeInput; tz: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const { control, register, handleSubmit, formState: { errors } } = useForm<UrgeInput>({ resolver: zodResolver(urgeSchema), defaultValues: initial });
  const triggers = useWatch({ control, name: "trigger_categories" });
  return (
    <form noValidate className="space-y-5" onSubmit={handleSubmit((v) => start(async () => {
      const res = await saveUrge(id, v);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Urge saved");
      router.push("/urges");
    }))}>
      <FormSection title="The urge" description={`Time in ${tz}.`}>
        <Field label="Date and time" htmlFor="occurred_at_local" error={errors.occurred_at_local?.message} className="sm:max-w-xs"><TextInput id="occurred_at_local" type="datetime-local" {...register("occurred_at_local")} /></Field>
        <ScaleField control={control} name="intensity" label="Intensity" required />
        <ChipsField control={control} name="trigger_categories" label="Trigger" options={TRIGGERS} hint="Choose all that apply." />
        {triggers?.includes("other") && <Field label="Other trigger" htmlFor="trigger_other"><TextInput id="trigger_other" maxLength={200} {...register("trigger_other")} /></Field>}
        <div className="grid gap-x-6 sm:grid-cols-3">
          <Controller control={control} name="resulted_in_consumption" render={({ field }) => <SwitchRow label="Led to consumption" checked={field.value} onChange={field.onChange} />} />
          <Controller control={control} name="resisted" render={({ field }) => <SwitchRow label="I resisted it" checked={field.value} onChange={field.onChange} />} />
          <Controller control={control} name="redirected_attention" render={({ field }) => <SwitchRow label="I redirected my attention" checked={field.value} onChange={field.onChange} />} />
        </div>
      </FormSection>
      <MoreFields label="More details — duration, emotional state, notes">
        <div className="max-w-xs"><NumberField control={control} name="duration_minutes" label="How long it lasted" suffix="min" min={0} max={1440} /></div>
        <Field label="Emotional state" htmlFor="emotional_state" hint="A few words, e.g. restless, lonely, calm."><TextInput id="emotional_state" maxLength={200} {...register("emotional_state")} /></Field>
        <Field label="Notes" htmlFor="notes" hint="Optional, non-explicit."><TextArea id="notes" maxLength={4000} rows={2} {...register("notes")} /></Field>
      </MoreFields>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
      </div>
    </form>
  );
}

export function ThoughtForm({ id, initial, tz }: { id: string | null; initial: ThoughtInput; tz: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const { control, register, handleSubmit, formState: { errors } } = useForm<ThoughtInput>({ resolver: zodResolver(thoughtSchema), defaultValues: initial });
  return (
    <form noValidate className="space-y-5" onSubmit={handleSubmit((v) => start(async () => {
      const res = await saveThought(id, v);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Thought record saved");
      router.push("/urges?tab=thoughts");
    }))}>
      <FormSection title="Intrusive thought" description={`Thoughts outside sessions. Time in ${tz}.`}>
        <Field label="Date and time" htmlFor="occurred_at_local" error={errors.occurred_at_local?.message} className="sm:max-w-xs"><TextInput id="occurred_at_local" type="datetime-local" {...register("occurred_at_local")} /></Field>
        <ScaleField control={control} name="intensity" label="Intensity" required />
        <Field label="Context" htmlFor="context" hint="Where you were or what you were doing, e.g. studying, in class, at work."><TextInput id="context" maxLength={200} {...register("context")} /></Field>
        <Controller control={control} name="led_to_urge" render={({ field }) => <SwitchRow label="The thought led to an urge" checked={field.value} onChange={field.onChange} />} />
      </FormSection>
      <MoreFields label="More details — frequency, duration, interference, notes">
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField control={control} name="frequency" label="How many times (approx.)" min={1} max={500} hint="In this episode or stretch of time." />
          <NumberField control={control} name="duration_minutes" label="Duration" suffix="min" min={0} max={1440} />
        </div>
        <ScaleField control={control} name="concentration_interference" label="Interference with concentration" />
        <ScaleField control={control} name="redirection_difficulty" label="Difficulty redirecting attention" />
        <Field label="Notes" htmlFor="notes" hint="Optional, non-explicit."><TextArea id="notes" maxLength={4000} rows={2} {...register("notes")} /></Field>
      </MoreFields>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
      </div>
    </form>
  );
}
