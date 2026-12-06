// Recurrence expansion and wall-clock conversions for the routine planner.
//
// Recurring activities are stored as a rule (st_recurring_rules) plus one real row per
// occurrence (st_activities, keyed by rule + occurrence_date). Occurrences are created
// for the dates the user actually looks at, so every planned block can carry its own
// status, actual duration and notes. Changing one occurrence marks it as an exception;
// deleting one hides it, so it is never re-created.

import { addDays, daysBetween, eachDay, localDateTimeToUtc, timeToMinutes, utcToLocalDateTime, weekStart, weekdayIndex, type ISODate } from "../dates";
import type { RecurringRule } from "../types";

type RuleShape = Pick<RecurringRule, "recurrence_type" | "weekdays" | "start_date" | "end_date" | "interval" | "enabled" | "exception_dates">;

/** Does the rule produce an occurrence on this calendar date? */
export function occursOn(rule: RuleShape, date: ISODate): boolean {
  if (!rule.enabled) return false;
  if (date < rule.start_date) return false;
  if (rule.end_date && date > rule.end_date) return false;
  if (rule.exception_dates?.includes(date)) return false;
  const wd = weekdayIndex(date);
  const interval = Math.max(1, rule.interval || 1);
  switch (rule.recurrence_type) {
    case "daily":
      return true;
    case "weekdays":
      return wd <= 4;
    case "weekends":
      return wd >= 5;
    case "weekly": {
      if (!rule.weekdays.includes(wd)) return false;
      const weeks = Math.round(daysBetween(weekStart(rule.start_date), weekStart(date)) / 7);
      return weeks % interval === 0;
    }
    case "interval":
      return daysBetween(rule.start_date, date) % interval === 0;
  }
}

/** Every occurrence date of the rule between from and to (inclusive). */
export function occurrenceDates(rule: RuleShape, from: ISODate, to: ISODate): ISODate[] {
  const start = rule.start_date > from ? rule.start_date : from;
  const end = rule.end_date && rule.end_date < to ? rule.end_date : to;
  if (start > end) return [];
  return eachDay(start, end).filter((d) => occursOn(rule, d));
}

/** Start and end (UTC ISO) of an occurrence. An end time at or before the start time ends the next day. */
export function occurrenceTimes(rule: Pick<RecurringRule, "start_time" | "end_time" | "timezone">, date: ISODate): { start: string; end: string } {
  const s = rule.start_time.slice(0, 5);
  const e = rule.end_time.slice(0, 5);
  const endDate = timeToMinutes(e) <= timeToMinutes(s) ? addDays(date, 1) : date;
  return { start: localDateTimeToUtc(`${date}T${s}`, rule.timezone), end: localDateTimeToUtc(`${endDate}T${e}`, rule.timezone) };
}

/** Human description, e.g. "Every Mon, Wed and Fri from 2 Dec". */
export function describeRule(rule: RuleShape): string {
  const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const list = (xs: number[]) => {
    const n = [...xs].sort((a, b) => a - b).map((x) => names[x]);
    return n.length <= 1 ? n.join("") : `${n.slice(0, -1).join(", ")} and ${n.at(-1)}`;
  };
  switch (rule.recurrence_type) {
    case "daily":
      return "Every day";
    case "weekdays":
      return "Weekdays (Mon–Fri)";
    case "weekends":
      return "Weekends (Sat–Sun)";
    case "weekly":
      return rule.interval > 1 ? `Every ${rule.interval} weeks on ${list(rule.weekdays)}` : `Every ${list(rule.weekdays)}`;
    case "interval":
      return rule.interval === 1 ? "Every day" : `Every ${rule.interval} days`;
  }
}

// ---------------------------------------------------------------------------
// Wall-clock helpers. The calendar works in "floating" local times of the user's
// timezone (YYYY-MM-DDTHH:mm), never in the browser's own timezone.
// ---------------------------------------------------------------------------

export function toWall(iso: string, tz: string): string {
  return utcToLocalDateTime(iso, tz);
}

export function fromWall(wall: string, tz: string): string {
  return localDateTimeToUtc(wall.slice(0, 16), tz);
}

/** Minutes between two UTC instants. */
export function minutesBetween(a: string, b: string): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
}

export function addMinutesIso(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60000).toISOString();
}

/** Overlap in minutes between [a1,a2) and [b1,b2), all UTC ISO strings. */
export function overlapMinutes(a1: string, a2: string, b1: string, b2: string): number {
  const s = Math.max(new Date(a1).getTime(), new Date(b1).getTime());
  const e = Math.min(new Date(a2).getTime(), new Date(b2).getTime());
  return e > s ? Math.round((e - s) / 60000) : 0;
}
