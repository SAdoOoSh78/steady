// Flattens a report into labelled rows, shared by the CSV and PDF exports.

import { formatDate, formatMinutes } from "./dates";
import type { Report } from "./analytics/report";
import { LEVELS } from "./analytics/severity";

export interface ReportRow { section: string; measure: string; value: string; previous?: string }

const n = (v: number | null | undefined, d = 1, suffix = "") => (v == null ? "no data" : `${Number(v).toFixed(d)}${suffix}`);

export function reportRows(r: Report): ReportRow[] {
  const c = r.current, p = r.previous;
  const rows: ReportRow[] = [
    { section: "Observation", measure: "Period", value: `${c.start} to ${c.end} (${c.days} days)` },
    { section: "Observation", measure: "Daily check-ins completed", value: `${c.checkinsCompleted} of ${c.days} (${c.checkinCoveragePct}%)`, previous: `${p.checkinsCompleted} of ${p.days}` },
    { section: "Observation", measure: "Days with any record", value: String(c.observedDays), previous: String(p.observedDays) },
    { section: "1. Total consumption", measure: "Hours", value: n(c.totalMinutes / 60, 1, "h"), previous: n(p.totalMinutes / 60, 1, "h") },
    { section: "2. Session frequency", measure: "Sessions", value: String(c.sessions), previous: String(p.sessions) },
    { section: "2. Session frequency", measure: "Consumption days", value: String(c.consumptionDays), previous: String(p.consumptionDays) },
    { section: "3. Duration", measure: "Average session", value: formatMinutes(c.avgSessionMinutes), previous: formatMinutes(p.avgSessionMinutes) },
    { section: "3. Duration", measure: "Longest session", value: formatMinutes(c.maxSessionMinutes), previous: formatMinutes(p.maxSessionMinutes) },
    { section: "4. Orgasm vs gooning", measure: "Orgasm sessions", value: `${c.orgasmSessions} (avg ${formatMinutes(c.orgasmAvgMinutes)})`, previous: String(p.orgasmSessions) },
    { section: "4. Orgasm vs gooning", measure: "Gooning sessions", value: `${c.goonSessions} (avg ${formatMinutes(c.goonAvgMinutes)})`, previous: String(p.goonSessions) },
    { section: "4. Orgasm vs gooning", measure: "Other sessions", value: String(c.otherSessions), previous: String(p.otherSessions) },
    ...r.comparison.filter((x) => x.result.nA + x.result.nB > 0).map((x) => ({
      section: "4. Orgasm vs gooning",
      measure: `${x.label} (orgasm / gooning)`,
      value: `${n(x.result.meanA)} / ${n(x.result.meanB)} ${x.unit}; ${x.result.meaningful ? "notable difference" : x.result.nA < 5 || x.result.nB < 5 ? "not enough data" : "no notable difference"}`,
    })),
    { section: "5. Urge intensity", measure: "Daily check-in average", value: n(c.avgUrge, 1, "/10"), previous: n(p.avgUrge, 1, "/10") },
    { section: "5. Urge intensity", measure: "Urge events (avg intensity, resisted)", value: `${c.urgeEvents} (${n(c.avgUrgeEventIntensity)}/10, ${c.urgesResisted} resisted)`, previous: String(p.urgeEvents) },
    { section: "6. Intrusive thoughts", measure: "Check-in intensity", value: n(c.avgIntrusive, 1, "/10"), previous: n(p.avgIntrusive, 1, "/10") },
    { section: "6. Intrusive thoughts", measure: "Check-in frequency", value: n(c.avgThoughtFrequency, 1, "/10"), previous: n(p.avgThoughtFrequency, 1, "/10") },
    { section: "6. Intrusive thoughts", measure: "Thought records", value: String(c.thoughtRecords), previous: String(p.thoughtRecords) },
    { section: "7. Emotional attachment", measure: "Average score", value: n(c.emotionalAttachment, 1, "/10"), previous: n(p.emotionalAttachment, 1, "/10") },
    { section: "8. Identity attachment", measure: "Average score", value: n(c.identityAttachment, 1, "/10"), previous: n(p.identityAttachment, 1, "/10") },
    { section: "9. Psychological reliance", measure: "Preoccupation", value: n(c.dependency.preoccupation, 1, "/10"), previous: n(p.dependency.preoccupation, 1, "/10") },
    { section: "9. Psychological reliance", measure: "Emotional reliance", value: n(c.dependency.reliance, 1, "/10"), previous: n(p.dependency.reliance, 1, "/10") },
    { section: "9. Psychological reliance", measure: "Reward comparison", value: n(c.dependency.reward, 1, "/10"), previous: n(p.dependency.reward, 1, "/10") },
    { section: "9. Psychological reliance", measure: "Perceived need", value: n(c.dependency.need, 1, "/10"), previous: n(p.dependency.need, 1, "/10") },
    { section: "10. Control", measure: "Personal control score", value: n(c.controlScore, 0, "/100"), previous: n(p.controlScore, 0, "/100") },
    { section: "10. Control", measure: "Difficulty stopping", value: n(c.avgDifficultyStopping, 1, "/10"), previous: n(p.avgDifficultyStopping, 1, "/10") },
    { section: "10. Control", measure: "Sessions over intended duration", value: String(c.exceededIntended), previous: String(p.exceededIntended) },
    { section: "10. Control", measure: "Commitments broken", value: String(c.commitmentsBroken), previous: String(p.commitmentsBroken) },
    { section: "11. Functional impact", measure: "Overall", value: n(c.functionalOverall, 0, "/100"), previous: n(p.functionalOverall, 0, "/100") },
    { section: "11. Functional impact", measure: "Education / work / sleep / social / development", value: [c.functionalDomains.education, c.functionalDomains.work, c.functionalDomains.sleep, c.functionalDomains.social, c.functionalDomains.development].map((v) => n(v, 0)).join(" / ") },
    { section: "12. Sleep", measure: "Average sleep", value: c.avgSleepMinutes == null ? "no data" : formatMinutes(c.avgSleepMinutes), previous: p.avgSleepMinutes == null ? "no data" : formatMinutes(p.avgSleepMinutes) },
    { section: "12. Sleep", measure: "Sleep quality", value: n(c.avgSleepQuality, 1, "/10"), previous: n(p.avgSleepQuality, 1, "/10") },
    { section: "12. Sleep", measure: "Days consumption delayed bedtime", value: String(c.delayedBedtimes), previous: String(p.delayedBedtimes) },
    { section: "13. Monitoring level", measure: "Latest in period", value: c.monitoringLevel ? `Level ${c.monitoringLevel} (${LEVELS[c.monitoringLevel - 1].name}), ${formatDate(c.monitoringLevelDate!)}` : "none saved in period", previous: p.monitoringLevel ? `Level ${p.monitoringLevel}` : "none" },
    ...(c.goals.length
      ? c.goals.map((g) => ({ section: "14. Goal performance", measure: g.title, value: `${g.met} of ${g.evaluated} kept${g.successRate != null ? ` (${g.successRate}%)` : ""}` }))
      : [{ section: "14. Goal performance", measure: "Goals", value: "no goal evaluated in this period" }]),
    ...r.changes.map((x) => ({
      section: "15. Changes from previous period",
      measure: x.label,
      value: x.current == null || x.previous == null ? "no comparison" : `${x.current}${x.unit} vs ${x.previous}${x.unit} (${x.current - x.previous >= 0 ? "+" : ""}${(x.current - x.previous).toFixed(1)})`,
    })),
    ...r.dataWarnings.map((w) => ({ section: "Data notes", measure: "Warning", value: w })),
  ];
  return rows;
}

export const REPORT_DISCLAIMER =
  "Personal self-monitoring report. Monitoring levels and scores are not clinical measures and do not diagnose any condition. Correlations in your records are not proof of cause.";
