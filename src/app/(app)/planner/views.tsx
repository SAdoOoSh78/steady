"use client";

import { useState } from "react";
import { CalendarCog, ListRestart, Palette, Sparkles } from "lucide-react";
import { PlannerCalendar, type PlannerRange } from "@/components/planner/planner-calendar";
import { DaySummaryPanel, WeekSummaryPanel } from "@/components/planner/summaries";
import { LinkButton, Notice } from "@/components/page";
import { weekStart, type ISODate } from "@/lib/dates";
import type { ActivityCategory, UserPreferences } from "@/lib/types";

interface Base {
  tz: string;
  today: ISODate;
  prefs: UserPreferences;
  categories: ActivityCategory[];
  initialDate?: ISODate;
}

export function PlannerLinks() {
  return (
    <>
      <LinkButton href="/planner/recurring" variant="outline" size="sm"><ListRestart aria-hidden /> Recurring</LinkButton>
      <LinkButton href="/planner/categories" variant="outline" size="sm"><Palette aria-hidden /> Categories</LinkButton>
      <LinkButton href="/planner/setup" variant="outline" size="sm"><CalendarCog aria-hidden /> Routine &amp; sleep</LinkButton>
    </>
  );
}

export function SetupNotice({ prefs }: { prefs: UserPreferences }) {
  if (prefs.routine_setup_done) return null;
  return (
    <Notice>
      <span className="inline-flex flex-wrap items-center gap-2">
        <Sparkles className="size-4" aria-hidden /> Start from your historical routine (university, work, gym, football, sleep) — every row is editable before anything is created.
        <LinkButton href="/planner/setup" size="xs" variant="secondary">Set up routine</LinkButton>
      </span>
    </Notice>
  );
}

export function DayPlanner({ tz, today, prefs, categories, initialDate }: Base) {
  const [range, setRange] = useState<PlannerRange | null>(null);
  const date = range?.view === "timeGridDay" ? range.start : initialDate ?? today;
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_26rem]">
      <PlannerCalendar tz={tz} today={today} prefs={prefs} categories={categories} initialView="timeGridDay" initialDate={initialDate}
        views={["timeGridDay", "timeGridThreeDay", "dayGridMonth", "listWeek"]} onRangeChange={setRange} />
      <DaySummaryPanel date={date} tz={tz} prefs={prefs} categories={categories} />
    </div>
  );
}

export function WeekPlanner({ tz, today, prefs, categories, initialDate }: Base) {
  const [range, setRange] = useState<PlannerRange | null>(null);
  const ws = weekStart(range?.start ?? initialDate ?? today);
  return (
    <div className="space-y-4">
      <PlannerCalendar tz={tz} today={today} prefs={prefs} categories={categories} initialView="timeGridWeek" initialDate={initialDate}
        views={["timeGridWeek", "timeGridThreeDay", "dayGridMonth", "listWeek"]} onRangeChange={setRange} height="78vh" />
      <WeekSummaryPanel weekStart={ws} tz={tz} prefs={prefs} categories={categories} />
    </div>
  );
}
