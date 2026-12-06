"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveControlSnapshot } from "@/app/actions/assessments";
import { Button } from "@/components/ui/button";
import { TimeChart, type SeriesDef } from "@/components/charts";
import { Field, Help, NativeSelect, ScaleInput, TextArea, TextInput } from "@/components/form-controls";

export function ControlSnapshotForm() {
  const [pending, start] = useTransition();
  const [days, setDays] = useState(7);
  const [attempts, setAttempts] = useState(0);
  const [reductions, setReductions] = useState(0);
  const [returned, setReturned] = useState(0);
  const [difficulty, setDifficulty] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Period" htmlFor="period">
          <NativeSelect id="period" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>Last 7 days</option>
            <option value={14}>Last 14 days</option>
            <option value={28}>Last 28 days</option>
          </NativeSelect>
        </Field>
        <Field label={<>Unsuccessful attempts to stop or cut down<Help>Outside individual sessions, e.g. a plan to skip a day that did not hold.</Help></>} htmlFor="attempts">
          <TextInput id="attempts" type="number" min={0} max={1000} value={attempts} onChange={(e) => setAttempts(Number(e.target.value || 0))} />
        </Field>
        <Field label="Attempts to quit or reduce" htmlFor="reductions">
          <TextInput id="reductions" type="number" min={0} max={1000} value={reductions} onChange={(e) => setReductions(Number(e.target.value || 0))} />
        </Field>
        <Field label="…of which I returned afterwards" htmlFor="returned">
          <TextInput id="returned" type="number" min={0} max={reductions} value={returned} onChange={(e) => setReturned(Math.min(reductions, Number(e.target.value || 0)))} />
        </Field>
      </div>
      <Field label="Overall, how difficult was it to stay in control in this period?">
        <ScaleInput value={difficulty} onChange={setDifficulty} label="Difficulty staying in control" />
      </Field>
      <Field label="Notes (optional)" htmlFor="snap-notes"><TextArea id="snap-notes" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      <Button
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await saveControlSnapshot({ period_days: days, unsuccessful_control_attempts: attempts, reduction_attempts: reductions, returned_after_attempt: returned, self_rated_difficulty: difficulty, notes: notes || null });
            if (!res.ok) return void toast.error(res.error);
            toast.success("Control snapshot saved");
          })
        }
      >
        {pending ? "Saving…" : "Save control snapshot"}
      </Button>
    </div>
  );
}

/** Planned versus actual duration per session; click a bar to open that session. */
export function PlannedActualChart({ data, series }: { data: Record<string, string | number | null>[]; series: SeriesDef[] }) {
  const router = useRouter();
  return (
    <TimeChart title="Planned versus actual duration" description="Sessions with an intended duration, oldest first. Click a bar to open the session." data={data} series={series} kind="bar" unit="m" xLabel="Session"
      onPointClick={(r) => r.id && router.push(`/sessions/view?id=${r.id}`)} clickHint="Click to open this session" />
  );
}

export function WeeklyControlChart({ data, series }: { data: Record<string, string | number | null>[]; series: SeriesDef[] }) {
  const router = useRouter();
  return (
    <TimeChart title="Control score by week" description="Weeks without sessions have no score (a gap, not zero or 100)." data={data} series={series} yMax={100} xLabel="Week of"
      onPointClick={(r) => r.key && router.push(`/sessions?from=${r.key}&to=${r.end}`)} clickHint="Click to open that week's sessions" />
  );
}
