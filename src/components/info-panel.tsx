"use client";

// Optional right-side "Today" panel (section 3, desktop): what is happening now, today's
// consumption against any daily limit, the next planned block and protected sleep.

import Link from "next/link";
import { useEffect, useState } from "react";
import { CircleCheck, Moon } from "lucide-react";
import { getActivities, getCheckin, getContext, getGoals, getPreferences, getSessions } from "@/lib/data";
import { addDays, formatMinutes, nowTimeIn, timeToMinutes, type ISODate } from "@/lib/dates";
import { GOAL_MODE_LABEL } from "@/lib/domain";
import { activeDailyLimit } from "@/lib/analytics/goals";
import { fromWall, toWall } from "@/lib/planner/recurrence";
import { useDataVersion } from "@/lib/refresh";
import type { Activity, DailyCheckin, Goal, Session, UserPreferences } from "@/lib/types";

type Data = { today: ISODate; now: string; prefs: UserPreferences; sessions: Session[]; checkin: DailyCheckin | null; activities: Activity[]; goals: Goal[] };

export function InfoPanel({ tz }: { tz: string }) {
  const version = useDataVersion();
  const [tick, setTick] = useState(0);
  const [d, setD] = useState<Data | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { today } = await getContext();
      const [prefs, sessions, checkin, activities, goals] = await Promise.all([
        getPreferences(), getSessions({ from: today, to: today }), getCheckin(today),
        getActivities({ fromIso: fromWall(`${today}T00:00`, tz), toIso: fromWall(`${addDays(today, 1)}T06:00`, tz) }), getGoals(),
      ]);
      if (alive) setD({ today, now: new Date().toISOString(), prefs, sessions, checkin, activities: activities.filter((a) => !a.hidden), goals });
    })().catch(() => {});
    return () => { alive = false; };
  }, [version, tz, tick]);

  if (!d) return <p className="text-xs text-muted-foreground">Loading today…</p>;

  const minutes = d.sessions.reduce((a, s) => a + s.duration_minutes, 0);
  const limit = activeDailyLimit(d.goals, d.today);
  const now = d.now;
  const current = d.activities.find((a) => a.start_datetime <= now && a.end_datetime > now && a.status !== "skipped");
  const next = d.activities.find((a) => a.start_datetime > now && a.status === "planned");
  const planned = d.activities.filter((a) => a.kind === "femdom_planned");
  const unrecorded = d.activities.filter((a) => a.status === "planned" && a.end_datetime < now && a.kind === "regular").length;
  const wake = d.prefs.target_wake.slice(0, 5);
  const latestBed = (() => {
    const m = (timeToMinutes(wake) - d.prefs.min_sleep_minutes + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  })();
  const t = (iso: string) => toWall(iso, tz).slice(11, 16);

  return (
    <div className="space-y-5 text-sm">
      <div>
        <div className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Today</div>
        <div className="mt-0.5 text-lg font-semibold tabular">{nowTimeIn(tz)}</div>
        <div className="text-xs text-muted-foreground">{GOAL_MODE_LABEL[d.prefs.goal_mode]}</div>
      </div>

      <div className="rounded-lg border p-3">
        <div className="text-xs text-muted-foreground">Consumption today</div>
        <div className="text-xl font-semibold tabular">{formatMinutes(minutes)}</div>
        <div className="text-xs text-muted-foreground">{d.sessions.length} session(s){limit != null ? ` · daily limit ${formatMinutes(limit)}${minutes > limit ? ` (over by ${formatMinutes(minutes - limit)})` : ` (${formatMinutes(limit - minutes)} left)`}` : ""}</div>
      </div>

      {planned.length > 0 && (
        <div>
          <div className="mb-1 text-xs font-medium text-muted-foreground">Planned session (optional)</div>
          <ul className="space-y-1">
            {planned.map((a) => (
              <li key={a.id} className="rounded-md bg-muted/50 px-2 py-1.5 text-xs">
                <span className="tabular">{t(a.start_datetime)}–{t(a.end_datetime)}</span> · intended {formatMinutes(a.planned_duration)}
                {a.max_duration ? ` · max ${formatMinutes(a.max_duration)}` : ""} · {a.status === "planned" ? "planned" : a.status}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-1.5">
        {current && <div><span className="text-xs text-muted-foreground">Now: </span>{current.title} <span className="text-xs text-muted-foreground tabular">until {t(current.end_datetime)}</span></div>}
        {next && <div><span className="text-xs text-muted-foreground">Next: </span>{next.title} <span className="text-xs text-muted-foreground tabular">at {t(next.start_datetime)}</span></div>}
        {!current && !next && <div className="text-xs text-muted-foreground">Nothing else planned today.</div>}
        {unrecorded > 0 && <Link href="/planner/day" className="block text-xs text-primary hover:underline">{unrecorded} earlier block(s) need a status</Link>}
      </div>

      <div className="rounded-lg border p-3 text-xs">
        <div className="mb-1 flex items-center gap-1.5 font-medium"><Moon className="size-3.5" aria-hidden /> Sleep</div>
        Target bedtime {d.prefs.target_bedtime.slice(0, 5)}, wake-up {wake}. For your minimum of {formatMinutes(d.prefs.min_sleep_minutes)}, be asleep by {latestBed}.
      </div>

      <div className="text-xs">
        {d.checkin ? (
          <span className="inline-flex items-center gap-1.5 text-muted-foreground"><CircleCheck className="size-3.5 text-[color:var(--status-good)]" aria-hidden /> Check-in done</span>
        ) : (
          <Link href="/checkin" className="text-primary hover:underline">Today&apos;s check-in is not done yet</Link>
        )}
      </div>
    </div>
  );
}
