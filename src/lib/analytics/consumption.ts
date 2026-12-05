// Consumption aggregates built only from recorded sessions and check-ins.
// A day with neither a session nor a check-in is "unobserved" — never assumed to be zero.

import {
  addDays, bucketKey, bucketKeys, bucketLabel, eachDay, type ISODate, monthStart, weekStart,
} from "../dates";
import type { DailyCheckin, Session } from "../types";
import { mean, round, sum } from "./stats";

export function inRange<T>(rows: T[], getDate: (r: T) => string, start: ISODate, end: ISODate): T[] {
  return rows.filter((r) => {
    const d = getDate(r);
    return d >= start && d <= end;
  });
}

/** Minutes per session_date. */
export function minutesByDate(sessions: Session[]): Map<ISODate, number> {
  const m = new Map<ISODate, number>();
  for (const s of sessions) m.set(s.session_date, (m.get(s.session_date) ?? 0) + s.duration_minutes);
  return m;
}

/** Dates that have any record (a session or a check-in). */
export function observedDates(sessions: Session[], checkins: DailyCheckin[]): Set<ISODate> {
  const s = new Set<ISODate>();
  sessions.forEach((x) => s.add(x.session_date));
  checkins.forEach((x) => s.add(x.checkin_date));
  return s;
}

export interface DashboardStats {
  minutesToday: number;
  minutesThisWeek: number;
  minutesThisMonth: number;
  sessionsThisWeek: number;
  rangeSessions: number;
  rangeMinutes: number;
  avgSessionMinutes: number | null;
  longestSession: Session | null;
  orgasmSessions: number;
  goonSessions: number;
  otherSessions: number;
  avgUrge: number | null;
  avgIntrusive: number | null;
  avgDifficultyStopping: number | null;
  avgSleepMinutes: number | null;
  checkinsInRange: number;
  daysInRange: number;
}

export function dashboardStats(
  allSessions: Session[],
  allCheckins: DailyCheckin[],
  today: ISODate,
  start: ISODate,
  end: ISODate,
): DashboardStats {
  const byDate = minutesByDate(allSessions);
  const wk = weekStart(today);
  const mo = monthStart(today);
  const sessions = inRange(allSessions, (s) => s.session_date, start, end);
  const checkins = inRange(allCheckins, (c) => c.checkin_date, start, end);
  const weekSessions = inRange(allSessions, (s) => s.session_date, wk, today);
  const longest = sessions.reduce<Session | null>((best, s) => (!best || s.duration_minutes > best.duration_minutes ? s : best), null);

  return {
    minutesToday: byDate.get(today) ?? 0,
    minutesThisWeek: sum(weekSessions.map((s) => s.duration_minutes)),
    minutesThisMonth: sum(inRange(allSessions, (s) => s.session_date, mo, today).map((s) => s.duration_minutes)),
    sessionsThisWeek: weekSessions.length,
    rangeSessions: sessions.length,
    rangeMinutes: sum(sessions.map((s) => s.duration_minutes)),
    avgSessionMinutes: mean(sessions.map((s) => s.duration_minutes)),
    longestSession: longest,
    orgasmSessions: sessions.filter((s) => s.session_type === "orgasm").length,
    goonSessions: sessions.filter((s) => s.session_type === "gooning").length,
    otherSessions: sessions.filter((s) => s.session_type === "other").length,
    avgUrge: mean(checkins.map((c) => c.urge_score)),
    avgIntrusive: mean(checkins.map((c) => c.intrusive_thought_score)),
    avgDifficultyStopping: mean(sessions.map((s) => s.difficulty_stopping)),
    avgSleepMinutes: mean(checkins.map((c) => c.sleep_duration)),
    checkinsInRange: checkins.length,
    daysInRange: eachDay(start, end).length,
  };
}

export type ConsumptionPoint = {
  key: ISODate;
  label: string;
  hours: number;
  orgasmHours: number;
  goonHours: number;
  otherHours: number;
  sessions: number;
};

/** Consumption hours bucketed by day, week or month, split by session type. */
export function consumptionSeries(
  sessions: Session[],
  start: ISODate,
  end: ISODate,
  bucket: "day" | "week" | "month",
): ConsumptionPoint[] {
  const keys = bucketKeys(start, end, bucket);
  const map = new Map<ISODate, ConsumptionPoint>(
    keys.map((k) => [k, { key: k, label: bucketLabel(k, bucket), hours: 0, orgasmHours: 0, goonHours: 0, otherHours: 0, sessions: 0 }]),
  );
  for (const s of inRange(sessions, (x) => x.session_date, start, end)) {
    const p = map.get(bucketKey(s.session_date, bucket));
    if (!p) continue;
    const h = s.duration_minutes / 60;
    p.hours += h;
    p.sessions += 1;
    if (s.session_type === "orgasm") p.orgasmHours += h;
    else if (s.session_type === "gooning") p.goonHours += h;
    else p.otherHours += h;
  }
  return [...map.values()].map((p) => ({
    ...p,
    hours: round(p.hours, 2)!,
    orgasmHours: round(p.orgasmHours, 2)!,
    goonHours: round(p.goonHours, 2)!,
    otherHours: round(p.otherHours, 2)!,
  }));
}

export const DURATION_BINS = [
  { label: "< 30m", min: 0, max: 30 },
  { label: "30–60m", min: 30, max: 60 },
  { label: "1–2h", min: 60, max: 120 },
  { label: "2–3h", min: 120, max: 180 },
  { label: "3–4h", min: 180, max: 240 },
  { label: "4–6h", min: 240, max: 360 },
  { label: "6–8h", min: 360, max: 480 },
  { label: "8h+", min: 480, max: Infinity },
];

export function durationDistribution(sessions: Session[]) {
  return DURATION_BINS.map((b) => {
    const inBin = sessions.filter((s) => s.duration_minutes >= b.min && s.duration_minutes < b.max);
    return {
      label: b.label,
      orgasm: inBin.filter((s) => s.session_type === "orgasm").length,
      gooning: inBin.filter((s) => s.session_type === "gooning").length,
      other: inBin.filter((s) => s.session_type === "other").length,
      total: inBin.length,
    };
  });
}

/** Average of a numeric field per bucket. Buckets with no data are null (a gap), never 0. */
export function averageSeries<T>(
  rows: T[],
  getDate: (r: T) => ISODate,
  fields: Record<string, (r: T) => number | null | undefined>,
  start: ISODate,
  end: ISODate,
  bucket: "day" | "week" | "month",
) {
  const keys = bucketKeys(start, end, bucket);
  const groups = new Map<ISODate, T[]>(keys.map((k) => [k, []]));
  for (const r of rows) {
    const d = getDate(r);
    if (d < start || d > end) continue;
    groups.get(bucketKey(d, bucket))?.push(r);
  }
  return keys.map((k) => {
    const rs = groups.get(k)!;
    const point: Record<string, string | number | null> = { key: k, label: bucketLabel(k, bucket) };
    for (const [name, get] of Object.entries(fields)) point[name] = round(mean(rs.map(get)), 2);
    return point;
  });
}

/** Days with consumption among observed days in [start, end]. */
export function consumptionFrequency(sessions: Session[], checkins: DailyCheckin[], start: ISODate, end: ISODate) {
  const s = inRange(sessions, (x) => x.session_date, start, end);
  const c = inRange(checkins, (x) => x.checkin_date, start, end);
  const observed = observedDates(s, c);
  const consumptionDays = new Set(s.map((x) => x.session_date));
  // A check-in that says "consumed" without a matching session still counts as a consumption day.
  c.filter((x) => x.consumed).forEach((x) => consumptionDays.add(x.checkin_date));
  return { observedDays: observed.size, consumptionDays: consumptionDays.size, totalDays: eachDay(start, end).length };
}

export function previousPeriod(start: ISODate, end: ISODate): { start: ISODate; end: ISODate } {
  const len = eachDay(start, end).length;
  return { start: addDays(start, -len), end: addDays(start, -1) };
}
