"use client";

import { ClientPage, type PageArgs } from "@/components/client-page";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getActivities, getCategories, getCheckin, getCheckins, getContext, getPreferences, getSessions, getTemplates } from "@/lib/data";
import { fromWall } from "@/lib/planner/recurrence";
import { summariseDay } from "@/lib/planner/summary";
import { addDays, formatDate, isISODate, shortTime } from "@/lib/dates";
import { deleteCheckin } from "@/app/actions/records";
import type { CheckinInput } from "@/lib/validation";
import { DeleteButton } from "@/components/delete-button";
import { PageHeader } from "@/components/page";
import { CheckinForm, type PlannerTotals } from "./checkin-form";

async function load({ searchParams }: PageArgs) {
  const { today, tz } = await getContext();
  const raw = (await searchParams).date;
  const date = isISODate(raw) && raw <= today ? raw : today;
  const [existing, sessions, recent, templates, prefs, categories, acts] = await Promise.all([
    getCheckin(date), getSessions({ from: date, to: date }), getCheckins({ from: addDays(today, -13), to: today }), getTemplates("checkin"),
    getPreferences(), getCategories(), getActivities({ fromIso: fromWall(`${date}T00:00`, tz), toIso: fromWall(`${addDays(date, 1)}T00:00`, tz) }),
  ]);
  const yesterdayRow = recent.find((c) => c.checkin_date === addDays(date, -1)) ?? null;
  const yesterday = yesterdayRow ? {
    bedtime: yesterdayRow.bedtime ? shortTime(yesterdayRow.bedtime) : null, wake_time: yesterdayRow.wake_time ? shortTime(yesterdayRow.wake_time) : null,
    study_hours: yesterdayRow.study_hours == null ? null : Number(yesterdayRow.study_hours), work_hours: yesterdayRow.work_hours == null ? null : Number(yesterdayRow.work_hours),
    exercise_minutes: yesterdayRow.exercise_minutes, social_interaction_minutes: yesterdayRow.social_interaction_minutes, household_minutes: yesterdayRow.household_minutes,
  } : null;
  const day = summariseDay({ activities: acts, categories, sessions, checkins: [], prefs, tz, now: new Date().toISOString() }, date);
  const planner: PlannerTotals | null = day.completedTotal > 0 ? {
    study_hours: Math.round((day.completed.study / 60) * 2) / 2, work_hours: Math.round((day.completed.work / 60) * 2) / 2,
    exercise_minutes: day.completed.exercise, household_minutes: day.completed.household, social_interaction_minutes: day.completed.social,
  } : null;
  const minutes = sessions.reduce((a, s) => a + s.duration_minutes, 0);

  const base: CheckinInput = existing
    ? (Object.fromEntries(Object.entries(existing).filter(([k]) => !["id", "user_id", "created_at", "updated_at"].includes(k))) as unknown as CheckinInput)
    : {
        checkin_date: date, consumed: sessions.length > 0, session_count: sessions.length, total_consumption_minutes: Math.min(minutes, 1440),
        masturbated: sessions.some((s) => s.masturbation), orgasmed: sessions.some((s) => s.orgasm), gooned: sessions.some((s) => s.session_type === "gooning"),
        urge_score: null, urge_enter_world: null, urge_difficulty_resisting: null, urge_emotional_comfort: null, urge_prolonged_immersion: null,
        thought_frequency: null, intrusive_thought_score: null, thought_redirect_difficulty: null, thought_next_session_minutes: null, thoughts_interrupted: null,
        happiness: null, sadness: null, loneliness: null, boredom: null, stress: null, anxiety: null, emotional_emptiness: null, satisfaction: null, motivation: null,
        bedtime: null, wake_time: null, sleep_duration: null, sleep_quality: null, consumption_delayed_bedtime: null, thoughts_affected_sleep: null,
        study_hours: null, work_hours: null, exercise_minutes: null, social_interaction_minutes: null, household_done: null,
        important_tasks_completed: null, tasks_postponed: null, interfered_commitments: null, functional_notes: null,
        thought_duration_minutes: null, thought_interference: null, concentration: null, fatigue: null, consumption_distress: null, household_minutes: null,
      };
  if (existing) {
    base.bedtime = existing.bedtime ? shortTime(existing.bedtime) : null;
    base.wake_time = existing.wake_time ? shortTime(existing.wake_time) : null;
    base.study_hours = existing.study_hours == null ? null : Number(existing.study_hours);
    base.work_hours = existing.work_hours == null ? null : Number(existing.work_hours);
  }

  const done = new Set(recent.map((c) => c.checkin_date));
  const last14 = Array.from({ length: 14 }, (_, i) => addDays(today, -13 + i));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily check-in"
        eyebrow="Record"
        description="About 2–4 minutes, one tap per answer. It records your state whether or not you watched anything. Skipped days stay empty; nothing is filled in for you."
        actions={existing ? <DeleteButton action={deleteCheckin.bind(null, existing.id)} what="this check-in" /> : undefined}
      />

      <div className="rounded-xl border bg-card p-3 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <Link href={`/checkin?date=${addDays(date, -1)}`} className="rounded-md p-2 hover:bg-muted" aria-label="Previous day"><ChevronLeft className="size-4" /></Link>
          <div className="text-center">
            <div className="font-semibold">{formatDate(date, "EEEE d MMMM yyyy")}</div>
            <div className="text-xs text-muted-foreground">{existing ? "Completed — changes save automatically" : "Not completed yet"}</div>
          </div>
          {date < today ? <Link href={`/checkin?date=${addDays(date, 1)}`} className="rounded-md p-2 hover:bg-muted" aria-label="Next day"><ChevronRight className="size-4" /></Link> : <span className="w-8" />}
        </div>
        <div className="mt-3 flex justify-center gap-1" aria-label="Last 14 days">
          {last14.map((d, i) => (
            <Link key={d} href={`/checkin?date=${d}`} title={formatDate(d)} aria-label={`${formatDate(d)}: ${done.has(d) ? "completed" : "not completed"}`} aria-current={d === date ? "date" : undefined}
              className={`${i < 6 ? "hidden sm:flex" : "flex"} size-8 shrink-0 flex-col items-center justify-center rounded-md text-[11px] leading-none tabular transition-colors ${done.has(d) ? "bg-primary/15 font-medium text-primary hover:bg-primary/25" : "border border-dashed text-muted-foreground hover:bg-muted"} ${d === date ? "ring-2 ring-primary" : ""}`}>
              {d.slice(8)}
            </Link>
          ))}
        </div>
      </div>

      <CheckinForm key={date} initial={base} fromSessions={{ count: sessions.length, minutes }} isNew={!existing} templates={templates} yesterday={yesterday} planner={planner} />
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Daily check-in"} />;
}
