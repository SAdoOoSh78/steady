"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Hourglass, Pause, Play, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ChipsInput, Field, ScaleInput } from "@/components/form-controls";
import { saveUrge } from "@/app/actions/records";
import { saveActivity } from "@/app/actions/planner";
import { saveGoal } from "@/app/actions/settings";
import { formatMinutes, utcToLocalDateTime } from "@/lib/dates";
import { TRIGGERS } from "@/lib/domain";
import type { ActivityCategory, Goal } from "@/lib/types";

const pad = (n: number) => String(n).padStart(2, "0");

/** Wait for a set time before deciding; the outcome is logged as an urge event. */
export function UrgeDelayTimer({ tz }: { tz: string }) {
  const [minutes, setMinutes] = useState(15);
  const [left, setLeft] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [intensity, setIntensity] = useState<number | null>(null);
  const [triggers, setTriggers] = useState<string[]>([]);
  const startedAt = useRef<string | null>(null);
  const [pending, start] = useTransition();

  // The countdown stops by itself at zero: "active" is derived, not stored.
  const active = running && (left ?? 0) > 0;
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setLeft((l) => (l == null ? l : Math.max(0, l - 1))), 1000);
    return () => window.clearInterval(id);
  }, [active]);
  useEffect(() => {
    if (left === 0 && typeof Notification !== "undefined" && Notification.permission === "granted") new Notification("Steady", { body: "Delay timer finished" });
  }, [left]);

  const begin = () => {
    startedAt.current = new Date().toISOString();
    setLeft(minutes * 60);
    setRunning(true);
  };
  const log = (outcome: "passed" | "redirected" | "consumed") => start(async () => {
    if (intensity == null) return void toast.error("Rate the urge intensity first (it is stored with the event)");
    const at = startedAt.current ?? new Date().toISOString();
    const res = await saveUrge(null, {
      occurred_at_local: utcToLocalDateTime(at, tz), intensity, duration_minutes: Math.round((Date.now() - new Date(at).getTime()) / 60000),
      trigger_categories: triggers, trigger_other: null, emotional_state: null,
      resulted_in_consumption: outcome === "consumed", resisted: outcome !== "consumed", redirected_attention: outcome === "redirected",
      notes: `Urge delay timer (${minutes} min).`,
    });
    if (!res.ok) return void toast.error(res.error);
    toast.success(outcome === "consumed" ? "Logged. That is useful information too — no judgement." : "Logged. Well noticed.");
    setLeft(null);
    setRunning(false);
    setIntensity(null);
    setTriggers([]);
  });

  return (
    <div className="space-y-4">
      <Field label="How strong is the urge right now?"><ScaleInput value={intensity} onChange={setIntensity} label="Urge intensity" /></Field>
      <Field label="What triggered it? (optional)"><ChipsInput options={TRIGGERS} value={triggers} onChange={setTriggers} /></Field>
      {left == null ? (
        <div className="flex flex-wrap items-center gap-2">
          {[5, 10, 15, 20, 30].map((m) => (
            <button key={m} type="button" aria-pressed={minutes === m} onClick={() => setMinutes(m)} className={`rounded-full border px-3 py-1 text-xs ${minutes === m ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}>{m} min</button>
          ))}
          <Button onClick={begin}><Hourglass aria-hidden /> Start delay</Button>
        </div>
      ) : (
        <div className="space-y-3 rounded-xl border p-4 text-center">
          <div className="text-5xl font-semibold tabular" aria-live="polite">{pad(Math.floor(left / 60))}:{pad(left % 60)}</div>
          <p className="text-sm text-muted-foreground">{left > 0 ? "Notice the urge without acting on it. Urges usually rise and fall like a wave." : "Time is up. How is the urge now?"}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {left > 0 && <Button variant="outline" size="sm" onClick={() => setRunning((r) => !r)}>{active ? <><Pause aria-hidden /> Pause</> : <><Play aria-hidden /> Resume</>}</Button>}
            <Button variant="outline" size="sm" onClick={() => { setLeft((l) => (l ?? 0) + 600); setRunning(true); }}><RotateCcw aria-hidden /> +10 min</Button>
          </div>
          <div className="flex flex-wrap justify-center gap-2 border-t pt-3">
            <Button size="sm" disabled={pending} onClick={() => log("passed")}>It passed</Button>
            <Button size="sm" variant="secondary" disabled={pending} onClick={() => log("redirected")}>I redirected my attention</Button>
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => log("consumed")}>I decided to consume</Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Alternative activities, taken from your own categories first; one tap puts one in the schedule now. */
export function Alternatives({ categories, ideas, tz }: { categories: ActivityCategory[]; ideas: string[]; tz: string }) {
  const [pending, start] = useTransition();
  const mine = categories.filter((c) => ["development", "health", "social", "responsibilities"].includes(c.group_key));
  const add = (title: string, categoryId: string | null) => start(async () => {
    const now = utcToLocalDateTime(new Date().toISOString(), tz);
    const [h, m] = now.slice(11, 16).split(":").map(Number);
    const endMin = Math.min(h * 60 + m + 30, 23 * 60 + 59);
    const res = await saveActivity(null, {
      title, category_id: categoryId, kind: "regular", start_local: now, end_local: `${now.slice(0, 10)}T${pad(Math.floor(endMin / 60))}:${pad(endMin % 60)}`,
      priority: "normal", status: "in_progress", actual_duration: null, deviation_reason: null, description: "Started as an alternative to an urge.", notes: null,
      max_duration: null, reminders: {}, unplanned: true,
    });
    if (!res.ok) return void toast.error(res.error);
    toast.success(`“${title}” added to today's schedule`);
  });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {mine.map((c) => (
          <button key={c.id} type="button" disabled={pending} onClick={() => add(c.name, c.id)} className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs hover:bg-muted">
            <span className="size-2 rounded-full" style={{ background: c.color }} aria-hidden /> {c.name}
          </button>
        ))}
      </div>
      <ul className="grid gap-1 text-sm sm:grid-cols-2">
        {ideas.map((i) => (
          <li key={i} className="flex items-center justify-between gap-2 rounded-md px-2 py-1 hover:bg-muted/50">
            <span>{i}</span>
            <Button size="xs" variant="ghost" disabled={pending} onClick={() => add(i, null)}>Start now</Button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">“Start now” adds a 30-minute block marked as in progress, so it also appears in your planned-versus-actual summary.</p>
    </div>
  );
}

/** Suggests a next weekly target from your recent weeks; you decide whether to apply it. */
export function GradualAdjustment({ recentWeeks, goal, today }: { recentWeeks: { week: string; minutes: number; recorded: number }[]; goal: Goal | null; today: string }) {
  const [step, setStep] = useState(10);
  const [pending, start] = useTransition();
  const usable = recentWeeks.filter((w) => w.recorded >= 4);
  const avg = usable.length ? usable.reduce((a, w) => a + w.minutes, 0) / usable.length : null;
  const base = goal?.target_value != null ? Math.min(Number(goal.target_value), avg ?? Infinity) : avg;
  const suggestion = base == null ? null : Math.max(0, Math.round((base * (1 - step / 100)) / 15) * 15);
  const apply = () => start(async () => {
    if (suggestion == null) return;
    const res = await saveGoal(goal?.id ?? null, {
      goal_type: "weekly_minutes", target_value: suggestion, config: {}, label: goal?.label ?? null,
      start_date: goal?.start_date ?? today, end_date: goal?.end_date ?? null, active: true,
    });
    if (!res.ok) return void toast.error(res.error);
    toast.success(`Weekly target set to ${formatMinutes(suggestion)}`);
  });
  return (
    <div className="space-y-3 text-sm">
      <ul className="space-y-1 text-muted-foreground">
        {recentWeeks.map((w) => <li key={w.week}>Week of {w.week}: {formatMinutes(w.minutes)} ({w.recorded} recorded days{w.recorded < 4 ? " — not used, too few records" : ""})</li>)}
      </ul>
      <p>Current weekly target: <strong>{goal?.target_value != null ? formatMinutes(Number(goal.target_value)) : "none"}</strong> · recent average: <strong>{formatMinutes(avg)}</strong></p>
      {suggestion == null ? (
        <p className="text-muted-foreground">Needs at least one recent week with 4 or more recorded days.</p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          Step:
          {[5, 10, 15, 20].map((s) => (
            <button key={s} type="button" aria-pressed={step === s} onClick={() => setStep(s)} className={`rounded-full border px-3 py-1 text-xs ${step === s ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}>{s}%</button>
          ))}
          <span>→ suggested next weekly target <strong className="tabular">{formatMinutes(suggestion)}</strong></span>
          <Button size="sm" disabled={pending} onClick={apply}>Apply</Button>
        </div>
      )}
      <p className="text-xs text-muted-foreground">A smaller step is easier to keep. Nothing changes unless you press Apply.</p>
    </div>
  );
}
