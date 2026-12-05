"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { saveOutcome } from "@/app/actions/records";
import { outcomeSchema, type OutcomeInput } from "@/lib/validation";
import { OUTCOME_CORE, OUTCOME_GOONING, OUTCOME_ORGASM } from "@/lib/questionnaires";
import type { SessionType } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { FormSection, ScaleField } from "@/components/form-controls";

export function OutcomeForm({ sessionId, type, initial }: { sessionId: string; type: SessionType; initial: OutcomeInput }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const { control, handleSubmit, formState } = useForm<OutcomeInput>({ resolver: zodResolver(outcomeSchema), defaultValues: initial });
  const extra = type === "orgasm" ? OUTCOME_ORGASM : type === "gooning" ? OUTCOME_GOONING : [];

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={handleSubmit((v) =>
        start(async () => {
          const res = await saveOutcome(sessionId, v);
          if (!res.ok) return void toast.error(res.error);
          toast.success("Questionnaire saved");
          router.push("/sessions");
        }),
      )}
    >
      <FormSection title="How do you feel now?" description="Rate each from 0 (not at all) to 10 (extremely). All eight are needed.">
        {OUTCOME_CORE.map((q) => <ScaleField key={q.id} control={control} name={q.id as keyof OutcomeInput} label={q.text} required />)}
      </FormSection>
      {extra.length > 0 && (
        <FormSection
          title={type === "orgasm" ? "Specific to orgasm sessions" : "Specific to gooning sessions"}
          description="Optional. Recorded independently each time; nothing is assumed."
        >
          {extra.map((q) => <ScaleField key={q.id} control={control} name={q.id as keyof OutcomeInput} label={q.text} />)}
        </FormSection>
      )}
      {Object.keys(formState.errors).length > 0 && <p role="alert" className="text-sm text-destructive">Please answer all required questions.</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        <Button type="button" variant="outline" onClick={() => router.push("/sessions")}>Skip for now</Button>
      </div>
    </form>
  );
}
