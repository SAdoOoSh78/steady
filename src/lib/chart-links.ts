// Click-through from a chart bucket to the underlying records.

import { addDays, monthEnd, type ISODate } from "./dates";

export function sessionsHref(key: ISODate, gran: "day" | "week" | "month"): string {
  if (gran === "day") return `/sessions?date=${key}`;
  const end = gran === "week" ? addDays(key, 6) : monthEnd(key);
  return `/sessions?from=${key}&to=${end}`;
}
