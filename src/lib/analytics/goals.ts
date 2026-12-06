// Goal evaluation. A goal is only evaluated on units (sessions, days, weeks) that
// fall within its active dates AND that have data. Unobserved days are not "successes".

import { addDays, eachDay, type ISODate, timeToMinutes, weekStart, weekdayIndex } from "../dates";
import { GOAL_TYPE_LABEL } from "../domain";
import type { DailyCheckin, Goal, Session } from "../types";
import { minutesByDate, observedDates } from "./consumption";
import { pct } from "./stats";

export interface GoalResult {
  goal: Goal;
  title: string;
  unit: "session" | "day" | "week";
  evaluated: number;
  met: number;
  exceeded: number;
  successRate: number | null;
  detail: string;
}

function overlap(goal: Goal, start: ISODate, end: ISODate): { start: ISODate; end: ISODate } | null {
  const s = goal.start_date > start ? goal.start_date : start;
  const e = goal.end_date && goal.end_date < end ? goal.end_date : end;
  return s <= e ? { start: s, end: e } : null;
}

export function goalTitle(goal: Goal): string {
  if (goal.label) return goal.label;
  const base = GOAL_TYPE_LABEL[goal.goal_type];
  switch (goal.goal_type) {
    case "max_session_minutes":
    case "max_daily_minutes":
    case "weekly_minutes":
      return `${base}: ${goal.target_value} min`;
    case "weekly_days":
      return `${base}: ${goal.target_value}`;
    case "sleep_protection":
      return `${base}: ${goal.config.time ?? "?"}`;
    default:
      return base;
  }
}

/** True when a session runs past the protected time (or crosses midnight when the time is in the evening). */
export function sessionViolatesSleepTime(s: Session, protect: string): boolean {
  const p = timeToMinutes(protect);
  const start = timeToMinutes(s.start_time);
  const end = timeToMinutes(s.end_time);
  const crossesMidnight = end <= start;
  // Normalise so times after midnight count as later than evening times.
  const norm = (t: number) => (t < 12 * 60 ? t + 1440 : t);
  const protectN = norm(p);
  const endN = crossesMidnight ? end + 1440 : norm(end);
  return endN > protectN;
}

export function evaluateGoal(goal: Goal, sessions: Session[], checkins: DailyCheckin[], start: ISODate, end: ISODate): GoalResult {
  const title = goalTitle(goal);
  const win = overlap(goal, start, end);
  const empty = (unit: GoalResult["unit"], detail: string): GoalResult => ({ goal, title, unit, evaluated: 0, met: 0, exceeded: 0, successRate: null, detail });
  if (!win) return empty("day", "Goal was not active in this period.");

  const ss = sessions.filter((s) => s.session_date >= win.start && s.session_date <= win.end);
  const cs = checkins.filter((c) => c.checkin_date >= win.start && c.checkin_date <= win.end);
  const byDate = minutesByDate(ss);
  const observed = observedDates(ss, cs);
  const target = goal.target_value ?? 0;

  const result = (unit: GoalResult["unit"], evaluated: number, met: number, detail: string): GoalResult => ({
    goal, title, unit, evaluated, met, exceeded: evaluated - met, successRate: pct(met, evaluated), detail,
  });

  switch (goal.goal_type) {
    case "max_session_minutes": {
      const met = ss.filter((s) => s.duration_minutes <= target).length;
      return result("session", ss.length, met, `${met} of ${ss.length} sessions within ${target} min.`);
    }
    case "max_daily_minutes": {
      const days = [...byDate.entries()];
      const met = days.filter(([, m]) => m <= target).length;
      return result("day", days.length, met, `${met} of ${days.length} consumption days within ${target} min.`);
    }
    case "weekly_minutes":
    case "weekly_days": {
      // Only complete weeks (Mon–Sun) inside the window, with at least 4 observed days.
      const weeks: ISODate[] = [];
      for (let w = weekStart(win.start); addDays(w, 6) <= win.end; w = addDays(w, 7)) if (w >= win.start) weeks.push(w);
      let evaluated = 0, met = 0;
      for (const w of weeks) {
        const days = eachDay(w, addDays(w, 6));
        if (days.filter((d) => observed.has(d)).length < 4) continue;
        evaluated++;
        const value = goal.goal_type === "weekly_minutes"
          ? days.reduce((a, d) => a + (byDate.get(d) ?? 0), 0)
          : days.filter((d) => byDate.has(d)).length;
        if (value <= target) met++;
      }
      const what = goal.goal_type === "weekly_minutes" ? `${target} min` : `${target} days`;
      return result("week", evaluated, met, evaluated ? `${met} of ${evaluated} complete weeks within ${what}.` : "No complete, sufficiently recorded week yet.");
    }
    case "non_consumption_days": {
      if (goal.config.alternate) {
        // A day fails if it AND the previous day both had consumption.
        const days = eachDay(win.start, win.end).filter((d) => observed.has(d));
        const evaluatedDays = days.filter((d) => byDate.has(d));
        const met = evaluatedDays.filter((d) => !byDate.has(addDays(d, -1))).length;
        return result("day", evaluatedDays.length, met, `${met} of ${evaluatedDays.length} consumption days were not directly after another consumption day.`);
      }
      const wd = goal.config.weekdays ?? [];
      const days = eachDay(win.start, win.end).filter((d) => wd.includes(weekdayIndex(d)) && observed.has(d));
      const met = days.filter((d) => !byDate.has(d)).length;
      return result("day", days.length, met, `${met} of ${days.length} recorded non-consumption days kept.`);
    }
    case "sleep_protection": {
      const time = goal.config.time ?? "23:00";
      const days = [...new Set(ss.map((s) => s.session_date))];
      const met = days.filter((d) => !ss.some((s) => s.session_date === d && sessionViolatesSleepTime(s, time))).length;
      return result("day", days.length, met, `${met} of ${days.length} consumption days ended before ${time}.`);
    }
    case "protected_commitment": {
      // Evaluated on observed days: a day fails if a session postponed study/work or the check-in reports interference.
      const days = [...observed];
      const failed = new Set<ISODate>();
      ss.filter((s) => s.postponed_study_work || s.broke_commitment).forEach((s) => failed.add(s.session_date));
      cs.filter((c) => c.interfered_commitments).forEach((c) => failed.add(c.checkin_date));
      const met = days.length - [...failed].filter((d) => observed.has(d)).length;
      return result("day", days.length, met, `${met} of ${days.length} recorded days without reported interference.`);
    }
    case "break_period": {
      // Only recorded days count: a day without any record is not evidence of a kept break.
      const days = [...observed].sort();
      const met = days.filter((d) => !byDate.has(d)).length;
      return result("day", days.length, met, `${met} of ${days.length} recorded days during the break without consumption.`);
    }
  }
}

export function evaluateGoals(goals: Goal[], sessions: Session[], checkins: DailyCheckin[], start: ISODate, end: ISODate) {
  return goals.map((g) => evaluateGoal(g, sessions, checkins, start, end));
}

/** The strictest active daily limit, used by the control score. */
export function activeDailyLimit(goals: Goal[], date: ISODate): number | null {
  const limits = goals
    .filter((g) => g.goal_type === "max_daily_minutes" && g.active && g.start_date <= date && (!g.end_date || g.end_date >= date))
    .map((g) => g.target_value)
    .filter((v): v is number => v != null);
  return limits.length ? Math.min(...limits) : null;
}
