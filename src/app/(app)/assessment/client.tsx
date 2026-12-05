"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { runSelfAssessment, saveControlSnapshot } from "@/app/actions/assessments";
import { Button } from "@/components/ui/button";
import { Field, NativeSelect, ScaleInput, TextInput } from "@/components/form-controls";

export function RunAssessmentButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await runSelfAssessment();
          if (!res.ok) return void toast.error(res.error);
          toast.success(res.data.level ? `Saved. Monitoring level ${res.data.level}.` : "Saved. No level yet: not enough data.");
          router.refresh();
        })
      }
    >
      {pending ? "Saving…" : "Save self-assessment"}
    </Button>
  );
}

export function ControlSnapshotForm() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [days, setDays] = useState(7);
  const [attempts, setAttempts] = useState(0);
  const [difficulty, setDifficulty] = useState<number | null>(null);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Period" htmlFor="period">
          <NativeSelect id="period" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>Last 7 days</option>
            <option value={14}>Last 14 days</option>
            <option value={28}>Last 28 days</option>
          </NativeSelect>
        </Field>
        <Field label="Unsuccessful attempts to cut down or stop in this period" htmlFor="attempts" hint="Outside individual sessions, e.g. a plan to skip a day that did not hold.">
          <TextInput id="attempts" type="number" min={0} max={1000} value={attempts} onChange={(e) => setAttempts(Number(e.target.value || 0))} />
        </Field>
      </div>
      <Field label="Overall, how difficult was it to stay in control in this period?">
        <ScaleInput value={difficulty} onChange={setDifficulty} />
      </Field>
      <Button
        variant="outline"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await saveControlSnapshot({ period_days: days, unsuccessful_control_attempts: attempts, self_rated_difficulty: difficulty, notes: null });
            if (!res.ok) return void toast.error(res.error);
            toast.success("Control snapshot saved");
            router.refresh();
          })
        }
      >
        {pending ? "Saving…" : "Save control snapshot"}
      </Button>
    </div>
  );
}
