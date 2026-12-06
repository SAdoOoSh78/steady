"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { ClientPage } from "@/components/client-page";
import { Notice, PageHeader, Section } from "@/components/page";
import { Button } from "@/components/ui/button";
import { ChipsInput, Field, NativeSelect, TextInput } from "@/components/form-controls";
import { applyRoutineSetup, savePreferences } from "@/app/actions/planner";
import { getCategories, getContext, getPreferences, getRules } from "@/lib/data";
import { formatMinutes, type ISODate } from "@/lib/dates";
import { PRIORITIES, RECURRENCE_TYPES, ROUTINE_TEMPLATE, WEEKDAYS } from "@/lib/domain";
import type { ActivityCategory, Priority, RecurrenceType, UserPreferences } from "@/lib/types";
import { PlannerLinks } from "../views";

const hours = (m: number | null) => (m == null ? "" : String(Math.round((m / 60) * 10) / 10));
const toMin = (h: string) => (h === "" ? null : Math.round(Number(h) * 60));

function PreferencesForm({ prefs }: { prefs: UserPreferences }) {
  const [v, setV] = useState({
    target_bedtime: prefs.target_bedtime.slice(0, 5), target_wake: prefs.target_wake.slice(0, 5),
    min_sleep: hours(prefs.min_sleep_minutes), pref_sleep: hours(prefs.preferred_sleep_minutes),
    focus_start: prefs.focus_start.slice(0, 5), focus_end: prefs.focus_end.slice(0, 5),
    study: hours(prefs.weekly_study_target_minutes), work: hours(prefs.weekly_work_target_minutes),
    household: hours(prefs.weekly_household_target_minutes), exercise: hours(prefs.weekly_exercise_target_minutes),
    day_start: prefs.planner_day_start.slice(0, 5), day_end: String(prefs.planner_day_end_hour),
    intended: prefs.default_intended_minutes == null ? "" : String(prefs.default_intended_minutes),
    max: prefs.default_max_minutes == null ? "" : String(prefs.default_max_minutes),
  });
  const [pending, start] = useTransition();
  const set = (p: Partial<typeof v>) => setV((x) => ({ ...x, ...p }));
  const save = () => start(async () => {
    const res = await savePreferences({
      target_bedtime: v.target_bedtime, target_wake: v.target_wake,
      min_sleep_minutes: toMin(v.min_sleep) ?? 360, preferred_sleep_minutes: toMin(v.pref_sleep) ?? 480,
      focus_start: v.focus_start, focus_end: v.focus_end,
      weekly_study_target_minutes: toMin(v.study), weekly_work_target_minutes: toMin(v.work),
      weekly_household_target_minutes: toMin(v.household), weekly_exercise_target_minutes: toMin(v.exercise),
      planner_day_start: v.day_start, planner_day_end_hour: Number(v.day_end),
      default_intended_minutes: v.intended ? Number(v.intended) : null, default_max_minutes: v.max ? Number(v.max) : null,
    });
    if (!res.ok) return void toast.error(res.error);
    toast.success("Saved");
  });
  const sleepWindow = (() => {
    const [bh, bm] = v.target_bedtime.split(":").map(Number);
    const [wh, wm] = v.target_wake.split(":").map(Number);
    return ((wh * 60 + wm) - (bh * 60 + bm) + 1440) % 1440;
  })();
  return (
    <div className="space-y-5">
      <div>
        <h3 className="mb-2 text-sm font-medium">Sleep (protected)</h3>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Target bedtime" htmlFor="p-bed"><TextInput id="p-bed" type="time" value={v.target_bedtime} onChange={(e) => set({ target_bedtime: e.target.value })} /></Field>
          <Field label="Target wake-up" htmlFor="p-wake"><TextInput id="p-wake" type="time" value={v.target_wake} onChange={(e) => set({ target_wake: e.target.value })} /></Field>
          <Field label="Minimum sleep (h)" htmlFor="p-min"><TextInput id="p-min" type="number" min={3} max={12} step={0.5} value={v.min_sleep} onChange={(e) => set({ min_sleep: e.target.value })} /></Field>
          <Field label="Preferred sleep (h)" htmlFor="p-pref"><TextInput id="p-pref" type="number" min={3} max={12} step={0.5} value={v.pref_sleep} onChange={(e) => set({ pref_sleep: e.target.value })} /></Field>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Preferred sleep window: {formatMinutes(sleepWindow)}. A planned session that would leave less than your minimum before the wake-up time is flagged. Sleep is never suggested as something to give up.</p>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-medium">Focus and planner hours</h3>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Best focus from" htmlFor="p-fs"><TextInput id="p-fs" type="time" value={v.focus_start} onChange={(e) => set({ focus_start: e.target.value })} /></Field>
          <Field label="Best focus until" htmlFor="p-fe"><TextInput id="p-fe" type="time" value={v.focus_end} onChange={(e) => set({ focus_end: e.target.value })} /></Field>
          <Field label="Timeline starts" htmlFor="p-ds"><TextInput id="p-ds" type="time" value={v.day_start} onChange={(e) => set({ day_start: e.target.value })} /></Field>
          <Field label="Timeline ends" htmlFor="p-de">
            <NativeSelect id="p-de" value={v.day_end} onChange={(e) => set({ day_end: e.target.value })}>
              {[22, 23, 24, 25, 26, 27, 28].map((h) => <option key={h} value={h}>{h >= 24 ? `${String(h - 24).padStart(2, "0")}:00 (next day)` : `${h}:00`}</option>)}
            </NativeSelect>
          </Field>
        </div>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-medium">Weekly targets (hours)</h3>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Study (all learning)" htmlFor="p-st" hint="Earlier: about 40 h."><TextInput id="p-st" type="number" min={0} max={168} step={0.5} value={v.study} onChange={(e) => set({ study: e.target.value })} /></Field>
          <Field label="Work" htmlFor="p-wo" hint="Earlier: about 15 h."><TextInput id="p-wo" type="number" min={0} max={168} step={0.5} value={v.work} onChange={(e) => set({ work: e.target.value })} /></Field>
          <Field label="Household" htmlFor="p-ho" hint="Earlier: about 8 h."><TextInput id="p-ho" type="number" min={0} max={168} step={0.5} value={v.household} onChange={(e) => set({ household: e.target.value })} /></Field>
          <Field label="Exercise" htmlFor="p-ex"><TextInput id="p-ex" type="number" min={0} max={168} step={0.5} value={v.exercise} onChange={(e) => set({ exercise: e.target.value })} /></Field>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Per-subject targets (Dutch, Cybersecurity, …) are set on the categories page.</p>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-medium">Defaults for planned sessions (optional)</h3>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Intended duration (min)" htmlFor="p-in"><TextInput id="p-in" type="number" min={1} max={1440} value={v.intended} onChange={(e) => set({ intended: e.target.value })} /></Field>
          <Field label="Maximum duration (min)" htmlFor="p-mx"><TextInput id="p-mx" type="number" min={1} max={1440} value={v.max} onChange={(e) => set({ max: e.target.value })} /></Field>
        </div>
      </div>
      <Button disabled={pending} onClick={save}>{pending ? "Saving…" : "Save preferences"}</Button>
    </div>
  );
}

type Row = { key: string; include: boolean; title: string; categoryName: string; recurrence: RecurrenceType; weekdays: number[]; start: string; end: string; priority: Priority; note?: string };

function RoutineRows({ categories, today, hasRules }: { categories: ActivityCategory[]; today: ISODate; hasRules: boolean }) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(() => ROUTINE_TEMPLATE.map((r) => ({ key: r.key, include: true, title: r.title, categoryName: r.category, recurrence: r.recurrence, weekdays: r.weekdays ?? [], start: r.start, end: r.end, priority: r.priority, note: r.note })));
  const [from, setFrom] = useState(today);
  const [pending, start] = useTransition();
  const upd = (i: number, p: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const create = () => start(async () => {
    const chosen = rows.filter((r) => r.include);
    const bad = chosen.find((r) => r.recurrence === "weekly" && r.weekdays.length === 0);
    if (bad) return void toast.error(`Choose weekdays for “${bad.title}”`);
    const res = await applyRoutineSetup(chosen, from);
    if (!res.ok) return void toast.error(res.error);
    toast.success(`${res.data.created} recurring activities created`);
    router.push("/planner/week");
  });
  return (
    <div className="space-y-4">
      <Notice>These are your historical routine values from the setup, not assumptions about today. Change, untick or extend anything; nothing is created until you press the button. Buffers and free time are included on purpose — not every minute is scheduled.</Notice>
      {hasRules && <Notice tone="warning">You already have recurring activities. Creating these too may duplicate them — untick rows you already have.</Notice>}
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={r.key} className="flex flex-wrap items-center gap-2 rounded-lg border p-2.5">
            <input type="checkbox" aria-label={`Include ${r.title}`} checked={r.include} onChange={(e) => upd(i, { include: e.target.checked })} />
            <TextInput aria-label="Title" className="h-8 w-44" value={r.title} onChange={(e) => upd(i, { title: e.target.value })} />
            <NativeSelect aria-label="Category" className="h-8 w-52" value={r.categoryName} onChange={(e) => upd(i, { categoryName: e.target.value })}>
              {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </NativeSelect>
            <NativeSelect aria-label="Repeats" className="h-8 w-44" value={r.recurrence} onChange={(e) => upd(i, { recurrence: e.target.value as RecurrenceType })}>
              {RECURRENCE_TYPES.filter((x) => x.value !== "once" && x.value !== "interval").map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
            </NativeSelect>
            <TextInput aria-label="Start" type="time" className="h-8 w-28" value={r.start} onChange={(e) => upd(i, { start: e.target.value })} />
            <TextInput aria-label="End" type="time" className="h-8 w-28" value={r.end} onChange={(e) => upd(i, { end: e.target.value })} />
            <NativeSelect aria-label="Priority" className="h-8 w-28" value={r.priority} onChange={(e) => upd(i, { priority: e.target.value as Priority })}>
              {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </NativeSelect>
            {r.recurrence === "weekly" && <div className="w-full pl-6"><ChipsInput options={WEEKDAYS.map((w, j) => ({ value: String(j), label: w }))} value={r.weekdays.map(String)} onChange={(x) => upd(i, { weekdays: x.map(Number) })} /></div>}
            {r.note && <p className="w-full pl-6 text-xs text-muted-foreground">{r.note}</p>}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Start from" htmlFor="setup-from"><TextInput id="setup-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Button disabled={pending} onClick={create}>{pending ? "Creating…" : `Create ${rows.filter((r) => r.include).length} recurring activities`}</Button>
      </div>
    </div>
  );
}

async function load() {
  const [{ today }, prefs, categories, rules] = await Promise.all([getContext(), getPreferences(), getCategories(), getRules()]);
  return (
    <div className="space-y-4">
      <PageHeader title="Routine, sleep and targets" description="Protected sleep, your focus window, weekly targets and your starting routine." actions={<PlannerLinks />} />
      <Section title="Preferences"><PreferencesForm prefs={prefs} /></Section>
      <Section title="Starting routine" description="From your earlier routine: university Mon–Fri 09:00–15:00, work on Saturday, gym, football on Sunday, wake-up 06:00."><RoutineRows categories={categories} today={today} hasRules={rules.length > 0} /></Section>
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title="Routine and sleep" />;
}
