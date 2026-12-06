// Planned-versus-actual routine analysis (sections 16.8–16.10). Formulas: docs/FORMULAS.md.
//
// Principles:
// - An activity whose time has passed but that has no recorded status is "unrecorded":
//   it is reported, never counted as missed or as done.
// - Deviations marked "unavoidable" and rescheduled activities are excluded from adherence.
// - Optional planned sessions are not obligations: skipping one is never a failure.

import { addDays, dateOfTimestamp, eachDay, localDateTimeToUtc, type ISODate } from "../dates";
import { STUDY_GROUPS } from "../domain";
import type { Activity, ActivityCategory, CategoryGroup, DailyCheckin, Session, UserPreferences } from "../types";
import { groupOf } from "./conflicts";
import { addMinutesIso, overlapMinutes } from "./recurrence";
import { mean, pct, round, sum } from "../analytics/stats";

export type SummaryBucket = "study" | "work" | "exercise" | "sleep" | "household" | "social" | "femdom" | "free_time" | "other";

export const BUCKET_LABEL: Record<SummaryBucket, string> = {
  study: "Study",
  work: "Work",
  exercise: "Exercise",
  sleep: "Sleep",
  household: "Household",
  social: "Social",
  femdom: "Planned femdom time",
  free_time: "Free time",
  other: "Other",
};

export function bucketOfGroup(g: CategoryGroup): SummaryBucket {
  if (STUDY_GROUPS.includes(g)) return "study";
  switch (g) {
    case "work": return "work";
    case "health": return "exercise";
    case "sleep": return "sleep";
    case "responsibilities": return "household";
    case "social": return "social";
    case "femdom": return "femdom";
    case "free_time": return "free_time";
    default: return "other";
  }
}

const emptyBuckets = (): Record<SummaryBucket, number> => ({ study: 0, work: 0, exercise: 0, sleep: 0, household: 0, social: 0, femdom: 0, free_time: 0, other: 0 });

/** Minutes actually spent, or null when not (yet) known. */
export function actualMinutes(a: Activity): number | null {
  switch (a.status) {
    case "completed":
      return a.actual_duration ?? a.planned_duration;
    case "partial":
      return a.actual_duration ?? 0;
    case "skipped":
    case "rescheduled":
      return 0;
    default:
      return null;
  }
}

export interface SessionInterval {
  session: Session;
  start: string;
  end: string;
}

export function sessionInterval(s: Session, tz: string): SessionInterval {
  const start = localDateTimeToUtc(`${s.session_date}T${s.start_time.slice(0, 5)}`, tz);
  return { session: s, start, end: addMinutesIso(start, s.duration_minutes) };
}

export interface RoutineSummary {
  start: ISODate;
  end: ISODate;
  days: number;
  planned: Record<SummaryBucket, number>;
  completed: Record<SummaryBucket, number>;
  plannedTotal: number;
  completedTotal: number;
  counts: { planned: number; completed: number; partial: number; skipped: number; rescheduled: number; inProgress: number; unrecorded: number; upcoming: number; unplanned: number };
  missed: Activity[];
  unplannedActivities: Activity[];
  unrecordedActivities: Activity[];
  deviations: { unavoidable: number; consumption: number; choice: number; other: number; unspecified: number };
  /** Minutes of planned activities lost to consumption: reported by the user, plus session overlap with unfinished activities. */
  displacedMinutes: number;
  displacedActivities: number;
  /** Completed (capped at plan) / planned, over activities with a recorded outcome, excluding unavoidable and rescheduled ones. */
  adherence: number | null;
  adherenceBaseMinutes: number;
  consumption: {
    actualMinutes: number;
    sessions: number;
    avgSessionMinutes: number | null;
    plannedMinutes: number;
    plannedSessions: number;
    plannedSkipped: number;
    /** Linked planned sessions: actual minus intended (positive = longer than planned). */
    linkedDifferenceMinutes: number;
    linkedSessions: number;
    unplannedSessions: number;
    sessionsOverIntended: number;
  };
  sleep: { avgMinutes: number | null; nights: number; nightsMeetingMinimum: number };
  checkinStudyHours: number | null;
  checkinWorkHours: number | null;
  targets: TargetProgress[];
}

export interface TargetProgress {
  key: string;
  label: string;
  targetMinutes: number;
  plannedMinutes: number;
  completedMinutes: number;
  /** completed / target, 0-100+ */
  pct: number | null;
}

export interface SummaryInput {
  activities: Activity[];
  categories: ActivityCategory[];
  sessions: Session[];
  checkins: DailyCheckin[];
  prefs: UserPreferences;
  tz: string;
  /** Current instant (UTC ISO); activities starting later are "upcoming". */
  now: string;
}

export function summariseRoutine(input: SummaryInput, start: ISODate, end: ISODate, opts: { weekly?: boolean } = {}): RoutineSummary {
  const { tz, now, prefs } = input;
  const cats = new Map(input.categories.map((c) => [c.id, c]));
  const acts = input.activities.filter((a) => !a.hidden && (() => { const d = dateOfTimestamp(a.start_datetime, tz); return d >= start && d <= end; })());
  const sessions = input.sessions.filter((s) => s.session_date >= start && s.session_date <= end);
  const checkins = input.checkins.filter((c) => c.checkin_date >= start && c.checkin_date <= end);

  const planned = emptyBuckets();
  const completed = emptyBuckets();
  const counts = { planned: 0, completed: 0, partial: 0, skipped: 0, rescheduled: 0, inProgress: 0, unrecorded: 0, upcoming: 0, unplanned: 0 };
  const deviations = { unavoidable: 0, consumption: 0, choice: 0, other: 0, unspecified: 0 };
  const missed: Activity[] = [];
  const unplannedActivities: Activity[] = [];
  const unrecordedActivities: Activity[] = [];
  let adherenceNum = 0, adherenceBase = 0;

  for (const a of acts) {
    const bucket = bucketOfGroup(groupOf(a, cats));
    const act = actualMinutes(a);
    if (a.unplanned) {
      counts.unplanned++;
      unplannedActivities.push(a);
    } else {
      planned[bucket] += a.planned_duration;
      counts.planned++;
    }
    if (act != null) completed[bucket] += act;

    switch (a.status) {
      case "completed": counts.completed++; break;
      case "partial": counts.partial++; missed.push(a); break;
      case "skipped": counts.skipped++; missed.push(a); break;
      case "rescheduled": counts.rescheduled++; break;
      case "in_progress": counts.inProgress++; break;
      case "planned":
        if (a.start_datetime > now) counts.upcoming++;
        else { counts.unrecorded++; unrecordedActivities.push(a); }
    }
    if (a.status === "partial" || a.status === "skipped") deviations[a.deviation_reason ?? "unspecified"]++;

    // Adherence: planned regular blocks with a recorded outcome. Optional planned sessions are excluded.
    const counted = !a.unplanned && a.kind !== "femdom_planned" && a.kind !== "femdom_reflection"
      && (a.status === "completed" || a.status === "partial" || a.status === "skipped")
      && a.deviation_reason !== "unavoidable";
    if (counted) {
      adherenceBase += a.planned_duration;
      adherenceNum += Math.min(act ?? 0, a.planned_duration);
    }
  }

  // Displacement: user-reported, plus overlap of recorded sessions with planned activities that were not completed.
  const intervals = sessions.map((s) => sessionInterval(s, tz));
  const displaced = new Map<string, number>();
  for (const a of acts) {
    if (a.unplanned || a.kind !== "regular") continue;
    if ((a.status === "skipped" || a.status === "partial") && a.deviation_reason === "consumption") {
      displaced.set(a.id, a.planned_duration - Math.min(actualMinutes(a) ?? 0, a.planned_duration));
      continue;
    }
    if (a.status === "completed" || a.deviation_reason === "unavoidable" || a.status === "rescheduled") continue;
    if (a.start_datetime > now) continue;
    const ov = sum(intervals.map((i) => overlapMinutes(a.start_datetime, a.end_datetime, i.start, i.end)));
    if (ov > 0) displaced.set(a.id, Math.max(displaced.get(a.id) ?? 0, ov));
  }

  // Consumption: planned (optional) sessions vs recorded sessions.
  const plannedSessions = acts.filter((a) => a.kind === "femdom_planned" && !a.unplanned);
  const linked = plannedSessions.filter((a) => a.related_session_id);
  const byId = new Map(input.sessions.map((s) => [s.id, s]));
  const linkedIds = new Set(linked.map((a) => a.related_session_id));
  let linkedDiff = 0, linkedCount = 0;
  for (const a of linked) {
    const s = byId.get(a.related_session_id!);
    if (!s) continue;
    linkedDiff += s.duration_minutes - a.planned_duration;
    linkedCount++;
  }

  const sleepVals = checkins.map((c) => c.sleep_duration).filter((v): v is number => v != null);
  const days = eachDay(start, end).length;

  // Targets (weekly views only).
  const targets: TargetProgress[] = [];
  if (opts.weekly) {
    const t = (key: string, label: string, target: number | null | undefined, plannedMin: number, done: number) => {
      if (!target) return;
      targets.push({ key, label, targetMinutes: target, plannedMinutes: plannedMin, completedMinutes: done, pct: round(pct(done, target), 0) });
    };
    t("study", "Study (all study and learning)", prefs.weekly_study_target_minutes, planned.study, completed.study);
    t("work", "Work", prefs.weekly_work_target_minutes, planned.work, completed.work);
    t("household", "Household responsibilities", prefs.weekly_household_target_minutes, planned.household, completed.household);
    t("exercise", "Exercise", prefs.weekly_exercise_target_minutes, planned.exercise, completed.exercise);
    for (const c of input.categories) {
      if (!c.weekly_target_minutes) continue;
      const mine = acts.filter((a) => a.category_id === c.id);
      t(`cat:${c.id}`, c.name, c.weekly_target_minutes, sum(mine.filter((a) => !a.unplanned).map((a) => a.planned_duration)), sum(mine.map((a) => actualMinutes(a) ?? 0)));
    }
  }

  const consumptionMinutes = sum(sessions.map((s) => s.duration_minutes));
  return {
    start, end, days,
    planned, completed,
    plannedTotal: sum(Object.values(planned)),
    completedTotal: sum(Object.values(completed)),
    counts, missed, unplannedActivities, unrecordedActivities, deviations,
    displacedMinutes: sum([...displaced.values()]),
    displacedActivities: displaced.size,
    adherence: round(pct(adherenceNum, adherenceBase), 0),
    adherenceBaseMinutes: adherenceBase,
    consumption: {
      actualMinutes: consumptionMinutes,
      sessions: sessions.length,
      avgSessionMinutes: round(mean(sessions.map((s) => s.duration_minutes)), 0),
      plannedMinutes: sum(plannedSessions.map((a) => a.planned_duration)),
      plannedSessions: plannedSessions.length,
      plannedSkipped: plannedSessions.filter((a) => a.status === "skipped").length,
      linkedDifferenceMinutes: linkedDiff,
      linkedSessions: linkedCount,
      unplannedSessions: sessions.filter((s) => !linkedIds.has(s.id)).length,
      sessionsOverIntended: sessions.filter((s) => s.intended_duration != null && s.duration_minutes > s.intended_duration).length,
    },
    sleep: { avgMinutes: round(mean(sleepVals), 0), nights: sleepVals.length, nightsMeetingMinimum: sleepVals.filter((v) => v >= prefs.min_sleep_minutes).length },
    checkinStudyHours: checkins.some((c) => c.study_hours != null) ? round(sum(checkins.map((c) => Number(c.study_hours ?? 0))), 1) : null,
    checkinWorkHours: checkins.some((c) => c.work_hours != null) ? round(sum(checkins.map((c) => Number(c.work_hours ?? 0))), 1) : null,
    targets,
  };
}

export function summariseDay(input: SummaryInput, date: ISODate) {
  return summariseRoutine(input, date, date);
}

export function summariseWeek(input: SummaryInput, weekStartDate: ISODate) {
  return summariseRoutine(input, weekStartDate, addDays(weekStartDate, 6), { weekly: true });
}

/** Compact numbers stored with a saved reflection so later edits to the plan don't change what was reviewed. */
export function snapshotOf(s: RoutineSummary) {
  return {
    plannedTotal: s.plannedTotal,
    completedTotal: s.completedTotal,
    planned: s.planned,
    completed: s.completed,
    adherence: s.adherence,
    displacedMinutes: s.displacedMinutes,
    displacedActivities: s.displacedActivities,
    consumptionMinutes: s.consumption.actualMinutes,
    sessions: s.consumption.sessions,
    plannedConsumptionMinutes: s.consumption.plannedMinutes,
    counts: s.counts,
  };
}
