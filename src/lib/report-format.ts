// Flattens a report into labelled rows, shared by the CSV and PDF exports.

import { formatDate, formatMinutes } from "./dates";
import type { Report } from "./analytics/report";
const h = (m: number) => `${(m / 60).toFixed(1)}h`;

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
    ...(c.sleepNightsMeetingMinimum != null ? [{ section: "12. Sleep", measure: "Nights meeting minimum sleep", value: String(c.sleepNightsMeetingMinimum), previous: String(p.sleepNightsMeetingMinimum ?? "") }] : []),
    { section: "13. Estimated profile", measure: "Personal monitoring estimate (latest saved in period)", value: c.estimatedCategory ? `${c.estimatedCategory} (${c.estimatedConfidence ?? "unknown"} confidence), ${formatDate(c.monitoringLevelDate!)}` : "none saved in period", previous: p.estimatedCategory ?? "none" },
    ...(c.screening?.length ? c.screening : ["none completed"]).map((v) => ({ section: "13. Estimated profile", measure: "Validated screening (not a diagnosis)", value: v })),
    ...(c.routine ? [
      { section: "14. Schedule", measure: "Planned / completed time", value: `${h(c.routine.plannedMinutes)} / ${h(c.routine.completedMinutes)}`, previous: p.routine ? `${h(p.routine.plannedMinutes)} / ${h(p.routine.completedMinutes)}` : "no data" },
      { section: "14. Schedule", measure: "Schedule adherence", value: c.routine.adherence == null ? "no recorded outcomes" : `${c.routine.adherence}%`, previous: p.routine?.adherence == null ? "no data" : `${p.routine.adherence}%` },
      { section: "14. Schedule", measure: "Study planned / done (planner)", value: `${h(c.routine.studyPlanned)} / ${h(c.routine.studyDone)}`, previous: p.routine ? h(p.routine.studyDone) : "no data" },
      { section: "14. Schedule", measure: "Work / exercise done (planner)", value: `${h(c.routine.workDone)} / ${h(c.routine.exerciseDone)}` },
      { section: "14. Schedule", measure: "Time displaced by consumption", value: `${h(c.routine.displacedMinutes)} (${c.routine.displacedActivities} activities)`, previous: p.routine ? h(p.routine.displacedMinutes) : "no data" },
      { section: "14. Schedule", measure: "Unavoidable changes / unrecorded blocks", value: `${c.routine.unavoidable} / ${c.routine.unrecorded}` },
      { section: "15. Planned vs actual consumption", measure: "Planned (optional) / actual", value: `${h(c.routine.plannedConsumptionMinutes)} in ${c.routine.plannedSessions} planned / ${h(c.totalMinutes)} in ${c.sessions} recorded`, previous: p.routine ? `${h(p.routine.plannedConsumptionMinutes)} / ${h(p.totalMinutes)}` : "no data" },
      { section: "15. Planned vs actual consumption", measure: "Sessions not on the plan", value: String(c.routine.unplannedSessions), previous: String(p.routine?.unplannedSessions ?? "") },
    ] : [{ section: "14. Schedule", measure: "Planner", value: "no planner data in this period" }]),
    ...(c.goals.length
      ? c.goals.map((g) => ({ section: "16. Goal performance", measure: g.title, value: `${g.met} of ${g.evaluated} kept${g.successRate != null ? ` (${g.successRate}%)` : ""}` }))
      : [{ section: "16. Goal performance", measure: "Goals", value: "no goal evaluated in this period" }]),
    ...r.changes.map((x) => ({
      section: "17. Changes from previous period",
      measure: x.label,
      value: x.current == null || x.previous == null ? "no comparison" : `${x.current}${x.unit} vs ${x.previous}${x.unit} (${x.current - x.previous >= 0 ? "+" : ""}${(x.current - x.previous).toFixed(1)})`,
    })),
    ...r.dataWarnings.map((w) => ({ section: "Data notes", measure: "Warning", value: w })),
  ];
  return rows;
}

export const REPORT_DISCLAIMER =
  "Personal self-monitoring report. Estimated categories and scores are not clinical measures and do not diagnose any condition. Missing check-ins are never counted as zero. Correlations in your records are not proof of cause.";
