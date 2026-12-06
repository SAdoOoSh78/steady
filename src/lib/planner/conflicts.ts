// Schedule conflict checks (sections 16.6 and 17.2). Warnings only: nothing is blocked,
// and nothing is ever moved or extended automatically.

import { addDays, formatMinutes, timeToMinutes } from "../dates";
import { CATEGORY_GROUP_LABEL } from "../domain";
import type { Activity, ActivityCategory, ActivityKind, CategoryGroup, UserPreferences } from "../types";
import { addMinutesIso, fromWall, minutesBetween, overlapMinutes, toWall } from "./recurrence";

export interface Conflict {
  kind: "overlap" | "overlap_if_max" | "sleep_window" | "sleep_window_if_max" | "bedtime";
  severity: "warning" | "info";
  message: string;
  activityId?: string;
}

/** Groups that are protected from being displaced by a planned session. */
export const PROTECTED_GROUPS: CategoryGroup[] = ["education", "work", "sleep", "social"];

export function groupOf(a: Pick<Activity, "kind" | "category_id">, cats: Map<string, ActivityCategory>): CategoryGroup {
  if (a.kind !== "regular") return "femdom";
  return (a.category_id && cats.get(a.category_id)?.group_key) || "other";
}

export function isProtected(a: Pick<Activity, "kind" | "category_id" | "priority">, cats: Map<string, ActivityCategory>): boolean {
  const c = a.category_id ? cats.get(a.category_id) : undefined;
  if (c?.protected) return true;
  if (a.priority === "high" || a.priority === "critical") return true;
  return PROTECTED_GROUPS.includes(groupOf(a, cats));
}

export interface CandidateActivity {
  id?: string | null;
  kind: ActivityKind;
  title?: string;
  start_datetime: string;
  end_datetime: string;
  max_duration?: number | null;
  category_id?: string | null;
}

/**
 * Minutes of sleep left between `endIso` and the next target wake-up, in the user's timezone.
 * If the session ends before the wake-up time on the same calendar day (after midnight),
 * that same morning counts; otherwise the following morning.
 */
export function sleepLeftAfter(endIso: string, prefs: Pick<UserPreferences, "target_wake">, tz: string): { minutes: number; wakeIso: string } {
  const wall = toWall(endIso, tz);
  const date = wall.slice(0, 10);
  const endMin = timeToMinutes(wall.slice(11, 16));
  const wake = prefs.target_wake.slice(0, 5);
  const wakeDate = endMin < timeToMinutes(wake) ? date : addDays(date, 1);
  const wakeIso = fromWall(`${wakeDate}T${wake}`, tz);
  return { minutes: minutesBetween(endIso, wakeIso), wakeIso };
}

/** Whether a local end time is later than the target bedtime (times after midnight count as later). */
export function pastBedtime(endIso: string, bedtime: string, tz: string): boolean {
  const t = timeToMinutes(toWall(endIso, tz).slice(11, 16));
  const b = timeToMinutes(bedtime.slice(0, 5));
  const norm = (x: number) => (x < 12 * 60 ? x + 1440 : x);
  return norm(t) > norm(b);
}

export function findConflicts(
  a: CandidateActivity,
  others: Activity[],
  cats: Map<string, ActivityCategory>,
  prefs: Pick<UserPreferences, "target_wake" | "target_bedtime" | "min_sleep_minutes">,
  tz: string,
): Conflict[] {
  const out: Conflict[] = [];
  const isSession = a.kind === "femdom_planned";
  const maxEnd = isSession && a.max_duration ? addMinutesIso(a.start_datetime, a.max_duration) : null;
  const relevant = others.filter((o) => o.id !== a.id && !o.hidden && o.status !== "skipped" && o.status !== "rescheduled");

  for (const o of relevant) {
    const ov = overlapMinutes(a.start_datetime, a.end_datetime, o.start_datetime, o.end_datetime);
    const prot = isProtected(o, cats);
    const what = `${o.title} (${CATEGORY_GROUP_LABEL[groupOf(o, cats)]})`;
    if (ov > 0) {
      if (isSession && prot) out.push({ kind: "overlap", severity: "warning", activityId: o.id, message: `Would displace ${formatMinutes(ov)} of ${what}.` });
      else out.push({ kind: "overlap", severity: "info", activityId: o.id, message: `Overlaps ${formatMinutes(ov)} with ${what}.` });
    } else if (maxEnd && prot) {
      const ovMax = overlapMinutes(a.start_datetime, maxEnd, o.start_datetime, o.end_datetime);
      if (ovMax > 0) out.push({ kind: "overlap_if_max", severity: "warning", activityId: o.id, message: `If the maximum duration is used, it would overlap ${formatMinutes(ovMax)} of ${what}.` });
    }
  }

  if (isSession) {
    const minSleep = prefs.min_sleep_minutes;
    const left = sleepLeftAfter(a.end_datetime, prefs, tz);
    const wake = prefs.target_wake.slice(0, 5);
    if (left.minutes < minSleep) {
      out.push({ kind: "sleep_window", severity: "warning", message: `Ending at ${toWall(a.end_datetime, tz).slice(11, 16)} leaves ${formatMinutes(Math.max(0, left.minutes))} before your ${wake} wake-up, below your minimum sleep of ${formatMinutes(minSleep)}.` });
    } else if (maxEnd) {
      const leftMax = sleepLeftAfter(maxEnd, prefs, tz);
      if (leftMax.minutes < minSleep) out.push({ kind: "sleep_window_if_max", severity: "warning", message: `If the maximum duration is used (until ${toWall(maxEnd, tz).slice(11, 16)}), only ${formatMinutes(Math.max(0, leftMax.minutes))} would remain before your ${wake} wake-up, below your minimum of ${formatMinutes(minSleep)}.` });
    }
    if (pastBedtime(a.end_datetime, prefs.target_bedtime, tz) && !out.some((c) => c.kind === "sleep_window")) {
      out.push({ kind: "bedtime", severity: "info", message: `Ends after your target bedtime of ${prefs.target_bedtime.slice(0, 5)}.` });
    }
  }
  return out;
}
