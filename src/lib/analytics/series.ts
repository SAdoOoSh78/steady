// Turn assessment history into chart rows: one point per assessment, oldest first.

import { formatDate } from "../dates";

export function assessmentSeries<T extends { assessment_date: string; created_at: string }>(
  rows: T[],
  fields: Record<string, (r: T) => number | null | undefined>,
  from?: string,
  to?: string,
) {
  return [...rows]
    .filter((r) => (!from || r.assessment_date >= from) && (!to || r.assessment_date <= to))
    .sort((a, b) => a.assessment_date.localeCompare(b.assessment_date) || a.created_at.localeCompare(b.created_at))
    .map((r) => {
      const row: Record<string, string | number | null> = { key: r.assessment_date, label: formatDate(r.assessment_date, "d MMM yy") };
      for (const [k, get] of Object.entries(fields)) {
        const v = get(r);
        row[k] = v == null ? null : Number(v);
      }
      return row;
    });
}
