import "server-only";
import { getAllData, getContext } from "./data";
import { isISODate, type ISODate } from "./dates";
import { buildReport, periodBounds, REPORT_PERIODS, type ReportPeriod } from "./analytics/report";

export interface ReportQuery {
  period: ReportPeriod;
  anchor: ISODate;
  start: ISODate;
  end: ISODate;
}

/** Parses report query parameters; anything invalid falls back to a safe default. */
export function parseReportQuery(sp: Record<string, string | string[] | undefined>, today: ISODate): ReportQuery {
  const get = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]);
  const period = (REPORT_PERIODS as readonly string[]).includes(get("period") ?? "") ? (get("period") as ReportPeriod) : "weekly";
  const anchorRaw = get("date");
  const anchor = isISODate(anchorRaw) && anchorRaw <= today ? anchorRaw : today;
  const s = get("start"), e = get("end");
  const bounds = periodBounds(period, anchor, isISODate(s) ? s : undefined, isISODate(e) ? e : undefined);
  return { period, anchor, ...bounds };
}

export async function loadReport(q: ReportQuery) {
  const ctx = await getContext();
  const data = await getAllData();
  const report = buildReport({ ...data, tz: ctx.tz }, q.period, q.start, q.end);
  return { report, ctx };
}
