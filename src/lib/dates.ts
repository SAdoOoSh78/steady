// Date helpers. Calendar dates are handled as "YYYY-MM-DD" strings and all
// arithmetic is done in UTC so the server's timezone never shifts a day.
// "Now" is always resolved in the user's configured timezone.

import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";

export type ISODate = string; // YYYY-MM-DD

function toUTC(d: ISODate): Date {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

function fromUTC(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}

export function isISODate(s: unknown): s is ISODate {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = toUTC(s);
  return !Number.isNaN(d.getTime()) && fromUTC(d) === s;
}

export function addDays(d: ISODate, n: number): ISODate {
  const x = toUTC(d);
  x.setUTCDate(x.getUTCDate() + n);
  return fromUTC(x);
}

export function addMonths(d: ISODate, n: number): ISODate {
  const x = toUTC(d);
  const day = x.getUTCDate();
  x.setUTCDate(1);
  x.setUTCMonth(x.getUTCMonth() + n);
  const last = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
  x.setUTCDate(Math.min(day, last));
  return fromUTC(x);
}

/** Whole days from a to b (b - a). */
export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((toUTC(b).getTime() - toUTC(a).getTime()) / 86_400_000);
}

/** Every date from start to end, inclusive. */
export function eachDay(start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

/** 0 = Monday ... 6 = Sunday */
export function weekdayIndex(d: ISODate): number {
  return (toUTC(d).getUTCDay() + 6) % 7;
}

/** Monday of the week containing d. */
export function weekStart(d: ISODate): ISODate {
  return addDays(d, -weekdayIndex(d));
}

export function monthStart(d: ISODate): ISODate {
  return d.slice(0, 7) + "-01";
}

export function monthEnd(d: ISODate): ISODate {
  return addDays(addMonths(monthStart(d), 1), -1);
}

export function quarterStart(d: ISODate): ISODate {
  const m = Number(d.slice(5, 7));
  const q = Math.floor((m - 1) / 3) * 3 + 1;
  return `${d.slice(0, 4)}-${String(q).padStart(2, "0")}-01`;
}

export function yearStart(d: ISODate): ISODate {
  return d.slice(0, 4) + "-01-01";
}

export function todayIn(tz: string): ISODate {
  return format(new TZDate(Date.now(), tz), "yyyy-MM-dd");
}

/** "HH:mm" right now in tz */
export function nowTimeIn(tz: string): string {
  return format(new TZDate(Date.now(), tz), "HH:mm");
}

/** Local calendar date of a UTC timestamp in tz. */
export function dateOfTimestamp(iso: string, tz: string): ISODate {
  return format(new TZDate(new Date(iso).getTime(), tz), "yyyy-MM-dd");
}

/** Hour (0-23) of a UTC timestamp in tz. */
export function hourOfTimestamp(iso: string, tz: string): number {
  return Number(format(new TZDate(new Date(iso).getTime(), tz), "H"));
}

/** Format a UTC timestamp for display in tz. */
export function formatTimestamp(iso: string, tz: string, pattern = "d MMM yyyy, HH:mm"): string {
  return format(new TZDate(new Date(iso).getTime(), tz), pattern);
}

/** "YYYY-MM-DDTHH:mm" (a wall-clock time in tz) -> UTC ISO string. */
export function localDateTimeToUtc(local: string, tz: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!m) throw new Error("Invalid local date-time");
  const [, y, mo, d, h, mi] = m.map(Number);
  return new Date(new TZDate(y, mo - 1, d, h, mi, 0, tz).getTime()).toISOString();
}

/** UTC ISO -> "YYYY-MM-DDTHH:mm" in tz, for datetime-local inputs. */
export function utcToLocalDateTime(iso: string, tz: string): string {
  return format(new TZDate(new Date(iso).getTime(), tz), "yyyy-MM-dd'T'HH:mm");
}

export function formatDate(d: ISODate, pattern = "d MMM yyyy"): string {
  return format(toUTCNoShift(d), pattern);
}

// A local Date object that has the same Y/M/D as d, for date-fns formatting.
function toUTCNoShift(d: ISODate): Date {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, m - 1, day);
}

/** "HH:MM[:SS]" -> minutes since midnight */
export function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function minutesBetweenTimes(start: string, end: string): number {
  const s = timeToMinutes(start);
  const e = timeToMinutes(end);
  return e > s ? e - s : e - s + 1440;
}

export function formatMinutes(min: number | null | undefined): string {
  if (min == null || Number.isNaN(min)) return "—";
  const m = Math.round(min);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
}

export function formatHours(min: number | null | undefined, digits = 1): string {
  if (min == null || Number.isNaN(min)) return "—";
  return `${(min / 60).toFixed(digits)}h`;
}

export function shortTime(t: string | null | undefined): string {
  return t ? t.slice(0, 5) : "—";
}

// ---------------------------------------------------------------------------
// Ranges used by charts and dashboard filters
// ---------------------------------------------------------------------------

export const RANGE_KEYS = ["7d", "30d", "90d", "6m", "12m", "all"] as const;
export type RangeKey = (typeof RANGE_KEYS)[number];

export const RANGE_LABELS: Record<RangeKey, string> = {
  "7d": "7 days",
  "30d": "30 days",
  "90d": "90 days",
  "6m": "6 months",
  "12m": "12 months",
  all: "All time",
};

export function parseRange(v: unknown, fallback: RangeKey = "30d"): RangeKey {
  return (RANGE_KEYS as readonly string[]).includes(v as string) ? (v as RangeKey) : fallback;
}

/** Inclusive start..end for a range ending today. `earliest` bounds "all". */
export function rangeBounds(range: RangeKey, today: ISODate, earliest?: ISODate | null): { start: ISODate; end: ISODate } {
  switch (range) {
    case "7d":
      return { start: addDays(today, -6), end: today };
    case "30d":
      return { start: addDays(today, -29), end: today };
    case "90d":
      return { start: addDays(today, -89), end: today };
    case "6m":
      return { start: addDays(addMonths(today, -6), 1), end: today };
    case "12m":
      return { start: addDays(addMonths(today, -12), 1), end: today };
    case "all":
      return { start: earliest && earliest < today ? earliest : addDays(today, -29), end: today };
  }
}

/** Chart bucket size appropriate for a span of days. */
export function bucketFor(start: ISODate, end: ISODate): "day" | "week" | "month" {
  const span = daysBetween(start, end) + 1;
  if (span <= 92) return "day";
  if (span <= 400) return "week";
  return "month";
}

export function bucketKey(d: ISODate, bucket: "day" | "week" | "month"): ISODate {
  if (bucket === "day") return d;
  if (bucket === "week") return weekStart(d);
  return monthStart(d);
}

export function bucketLabel(key: ISODate, bucket: "day" | "week" | "month"): string {
  if (bucket === "month") return formatDate(key, "MMM yy");
  return formatDate(key, "d MMM");
}

export function bucketKeys(start: ISODate, end: ISODate, bucket: "day" | "week" | "month"): ISODate[] {
  const keys: ISODate[] = [];
  let k = bucketKey(start, bucket);
  while (k <= end) {
    keys.push(k);
    k = bucket === "day" ? addDays(k, 1) : bucket === "week" ? addDays(k, 7) : addMonths(k, 1);
  }
  return keys;
}
