// Section 16 — Period reports. Every report states its observation period and how
// many check-ins were completed, so missing data is never mistaken for improvement.

import {
  addDays, addMonths, dateOfTimestamp, eachDay, type ISODate, monthEnd, monthStart, quarterStart, weekStart, yearStart,
} from "../dates";
import type {
  Activity, ActivityCategory, DailyCheckin, DependencyAssessment, EmotionalAssessment, FunctionalImpact, Goal,
  IdentityAssessment, Screening, SeverityAssessment, Session, UrgeEvent, IntrusiveThought, UserPreferences,
} from "../types";
import { summariseRoutine } from "../planner/summary";
import { categoryOf, CATEGORY_NAME } from "./severity";
import { instrumentLabel } from "../instruments";
import { computeControl } from "./control";
import { compareSessionTypes } from "./comparison";
import { consumptionFrequency, inRange } from "./consumption";
import { evaluateGoals } from "./goals";
import { mean, round, sum } from "./stats";

export const REPORT_PERIODS = ["daily", "weekly", "monthly", "quarterly", "annual", "custom"] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];

export function periodBounds(period: ReportPeriod, anchor: ISODate, customStart?: ISODate, customEnd?: ISODate): { start: ISODate; end: ISODate } {
  switch (period) {
    case "daily": return { start: anchor, end: anchor };
    case "weekly": { const s = weekStart(anchor); return { start: s, end: addDays(s, 6) }; }
    case "monthly": return { start: monthStart(anchor), end: monthEnd(anchor) };
    case "quarterly": { const s = quarterStart(anchor); return { start: s, end: addDays(addMonths(s, 3), -1) }; }
    case "annual": { const s = yearStart(anchor); return { start: s, end: addDays(addMonths(s, 12), -1) }; }
    case "custom": {
      const s = customStart ?? anchor, e = customEnd ?? anchor;
      return s <= e ? { start: s, end: e } : { start: e, end: s };
    }
  }
}

export interface ReportData {
  sessions: Session[];
  checkins: DailyCheckin[];
  urges: UrgeEvent[];
  thoughts: IntrusiveThought[];
  emotional: EmotionalAssessment[];
  identity: IdentityAssessment[];
  dependency: DependencyAssessment[];
  functional: FunctionalImpact[];
  severity: SeverityAssessment[];
  goals: Goal[];
  tz: string;
  /** Planner data, when available. */
  activities?: Activity[];
  categories?: ActivityCategory[];
  preferences?: UserPreferences | null;
  /** Validated screening results and professional assessments, when available. */
  screenings?: Screening[];
}

export interface PeriodSummary {
  start: ISODate;
  end: ISODate;
  days: number;
  checkinsCompleted: number;
  checkinCoveragePct: number;
  observedDays: number;
  totalMinutes: number;
  sessions: number;
  consumptionDays: number;
  avgSessionMinutes: number | null;
  maxSessionMinutes: number | null;
  orgasmSessions: number;
  goonSessions: number;
  otherSessions: number;
  orgasmAvgMinutes: number | null;
  goonAvgMinutes: number | null;
  avgUrge: number | null;
  urgeEvents: number;
  avgUrgeEventIntensity: number | null;
  urgesResisted: number;
  avgIntrusive: number | null;
  thoughtRecords: number;
  avgThoughtFrequency: number | null;
  emotionalAttachment: number | null;
  identityAttachment: number | null;
  dependency: { preoccupation: number | null; reliance: number | null; reward: number | null; need: number | null };
  controlScore: number | null;
  avgDifficultyStopping: number | null;
  exceededIntended: number;
  commitmentsBroken: number;
  functionalOverall: number | null;
  functionalDomains: { education: number | null; work: number | null; sleep: number | null; social: number | null; development: number | null };
  avgSleepMinutes: number | null;
  avgSleepQuality: number | null;
  delayedBedtimes: number;
  monitoringLevel: number | null;
  monitoringLevelDate: string | null;
  estimatedCategory: string | null;
  estimatedConfidence: string | null;
  /** Latest validated screening result per instrument up to the end of the period. */
  screening: string[];
  sleepNightsMeetingMinimum: number | null;
  routine: {
    plannedMinutes: number;
    completedMinutes: number;
    adherence: number | null;
    studyPlanned: number;
    studyDone: number;
    workDone: number;
    exerciseDone: number;
    displacedMinutes: number;
    displacedActivities: number;
    unrecorded: number;
    unavoidable: number;
    plannedConsumptionMinutes: number;
    plannedSessions: number;
    unplannedSessions: number;
  } | null;
  goals: { title: string; met: number; evaluated: number; successRate: number | null; detail: string }[];
}

function assessmentsIn<T extends { assessment_date: string }>(rows: T[], start: ISODate, end: ISODate) {
  return rows.filter((r) => r.assessment_date >= start && r.assessment_date <= end);
}

export function summarisePeriod(d: ReportData, start: ISODate, end: ISODate): PeriodSummary {
  const s = inRange(d.sessions, (x) => x.session_date, start, end);
  const c = inRange(d.checkins, (x) => x.checkin_date, start, end);
  const inPeriod = (iso: string) => { const k = dateOfTimestamp(iso, d.tz); return k >= start && k <= end; };
  const u = d.urges.filter((x) => inPeriod(x.occurred_at));
  const t = d.thoughts.filter((x) => inPeriod(x.occurred_at));
  const freq = consumptionFrequency(d.sessions, d.checkins, start, end);
  const control = computeControl(d.sessions, d.goals, start, end);
  const em = assessmentsIn(d.emotional, start, end);
  const id = assessmentsIn(d.identity, start, end);
  const dp = assessmentsIn(d.dependency, start, end);
  const fn = assessmentsIn(d.functional, start, end);
  const sev = d.severity.filter((x) => x.assessment_date >= start && x.assessment_date <= end && x.overall_monitoring_level != null)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const days = eachDay(start, end).length;
  const orgasm = s.filter((x) => x.session_type === "orgasm");
  const goon = s.filter((x) => x.session_type === "gooning");
  const num = (v: number | null | undefined) => (v == null ? null : Number(v));

  return {
    start, end, days,
    checkinsCompleted: c.length,
    checkinCoveragePct: round((c.length / days) * 100, 0)!,
    observedDays: freq.observedDays,
    totalMinutes: sum(s.map((x) => x.duration_minutes)),
    sessions: s.length,
    consumptionDays: freq.consumptionDays,
    avgSessionMinutes: round(mean(s.map((x) => x.duration_minutes)), 0),
    maxSessionMinutes: s.length ? Math.max(...s.map((x) => x.duration_minutes)) : null,
    orgasmSessions: orgasm.length,
    goonSessions: goon.length,
    otherSessions: s.length - orgasm.length - goon.length,
    orgasmAvgMinutes: round(mean(orgasm.map((x) => x.duration_minutes)), 0),
    goonAvgMinutes: round(mean(goon.map((x) => x.duration_minutes)), 0),
    avgUrge: round(mean(c.map((x) => x.urge_score)), 1),
    urgeEvents: u.length,
    avgUrgeEventIntensity: round(mean(u.map((x) => x.intensity)), 1),
    urgesResisted: u.filter((x) => x.resisted).length,
    avgIntrusive: round(mean(c.map((x) => x.intrusive_thought_score)), 1),
    thoughtRecords: t.length,
    avgThoughtFrequency: round(mean(c.map((x) => x.thought_frequency)), 1),
    emotionalAttachment: round(mean(em.map((x) => num(x.emotional_attachment_score))), 1),
    identityAttachment: round(mean(id.map((x) => num(x.identity_attachment_score))), 1),
    dependency: {
      preoccupation: round(mean(dp.map((x) => num(x.preoccupation_score))), 1),
      reliance: round(mean(dp.map((x) => num(x.emotional_reliance_score))), 1),
      reward: round(mean(dp.map((x) => num(x.reward_comparison_score))), 1),
      need: round(mean(dp.map((x) => num(x.perceived_need_score))), 1),
    },
    controlScore: control.controlScore,
    avgDifficultyStopping: control.avgDifficultyStopping,
    exceededIntended: control.exceededIntended,
    commitmentsBroken: control.commitmentsBroken,
    functionalOverall: round(mean(fn.map((x) => num(x.overall_impact))), 1),
    functionalDomains: {
      education: round(mean(fn.map((x) => num(x.education_impact))), 1),
      work: round(mean(fn.map((x) => num(x.work_impact))), 1),
      sleep: round(mean(fn.map((x) => num(x.sleep_impact))), 1),
      social: round(mean(fn.map((x) => num(x.social_impact))), 1),
      development: round(mean(fn.map((x) => num(x.personal_development_impact))), 1),
    },
    avgSleepMinutes: round(mean(c.map((x) => x.sleep_duration)), 0),
    avgSleepQuality: round(mean(c.map((x) => x.sleep_quality)), 1),
    delayedBedtimes: c.filter((x) => x.consumption_delayed_bedtime).length,
    monitoringLevel: sev?.overall_monitoring_level ?? null,
    monitoringLevelDate: sev?.assessment_date ?? null,
    estimatedCategory: sev && categoryOf(sev) ? CATEGORY_NAME[categoryOf(sev)!] : null,
    estimatedConfidence: sev?.confidence ?? null,
    screening: [...new Map((d.screenings ?? [])
      .filter((x) => x.kind !== "professional" && x.total != null && x.completed_on <= end)
      .map((x) => [x.instrument, x] as const)).values()]
      .map((x) => `${instrumentLabel(x.instrument)} ${round(Number(x.total), 0)}${x.cutoff != null ? ` (cut-off ${round(Number(x.cutoff), 0)}: ${x.positive ? "at or above" : "below"})` : ""}, ${x.completed_on}`),
    sleepNightsMeetingMinimum: d.preferences ? c.filter((x) => x.sleep_duration != null && x.sleep_duration >= d.preferences!.min_sleep_minutes).length : null,
    routine: (() => {
      if (!d.activities || !d.categories || !d.preferences) return null;
      const r = summariseRoutine({ activities: d.activities, categories: d.categories, sessions: d.sessions, checkins: d.checkins, prefs: d.preferences, tz: d.tz, now: new Date().toISOString() }, start, end);
      if (!r.plannedTotal && !r.completedTotal && !r.consumption.plannedSessions) return null;
      return {
        plannedMinutes: r.plannedTotal, completedMinutes: r.completedTotal, adherence: r.adherence,
        studyPlanned: r.planned.study, studyDone: r.completed.study, workDone: r.completed.work, exerciseDone: r.completed.exercise,
        displacedMinutes: r.displacedMinutes, displacedActivities: r.displacedActivities, unrecorded: r.counts.unrecorded, unavoidable: r.deviations.unavoidable,
        plannedConsumptionMinutes: r.consumption.plannedMinutes, plannedSessions: r.consumption.plannedSessions, unplannedSessions: r.consumption.unplannedSessions,
      };
    })(),
    goals: evaluateGoals(d.goals, d.sessions, d.checkins, start, end)
      .filter((g) => g.evaluated > 0)
      .map((g) => ({ title: g.title, met: g.met, evaluated: g.evaluated, successRate: round(g.successRate, 0), detail: g.detail })),
  };
}

export interface ReportChange {
  label: string;
  current: number | null;
  previous: number | null;
  unit: string;
}

export interface Report {
  period: ReportPeriod;
  current: PeriodSummary;
  previous: PeriodSummary;
  changes: ReportChange[];
  comparison: ReturnType<typeof compareSessionTypes>;
  dataWarnings: string[];
}

export function buildReport(d: ReportData, period: ReportPeriod, start: ISODate, end: ISODate): Report {
  const len = eachDay(start, end).length;
  const prevStart = addDays(start, -len), prevEnd = addDays(start, -1);
  const current = summarisePeriod(d, start, end);
  const previous = summarisePeriod(d, prevStart, prevEnd);

  const changes: ReportChange[] = [
    { label: "Total consumption", current: round(current.totalMinutes / 60, 1), previous: round(previous.totalMinutes / 60, 1), unit: "h" },
    { label: "Sessions", current: current.sessions, previous: previous.sessions, unit: "" },
    { label: "Average session", current: current.avgSessionMinutes, previous: previous.avgSessionMinutes, unit: "min" },
    { label: "Urge intensity (check-ins)", current: current.avgUrge, previous: previous.avgUrge, unit: "/10" },
    { label: "Intrusive thoughts (check-ins)", current: current.avgIntrusive, previous: previous.avgIntrusive, unit: "/10" },
    { label: "Difficulty stopping", current: current.avgDifficultyStopping, previous: previous.avgDifficultyStopping, unit: "/10" },
    { label: "Personal control score", current: current.controlScore, previous: previous.controlScore, unit: "/100" },
    { label: "Emotional attachment", current: current.emotionalAttachment, previous: previous.emotionalAttachment, unit: "/10" },
    { label: "Identity attachment", current: current.identityAttachment, previous: previous.identityAttachment, unit: "/10" },
    { label: "Functional impact", current: current.functionalOverall, previous: previous.functionalOverall, unit: "/100" },
    { label: "Average sleep", current: current.avgSleepMinutes == null ? null : round(current.avgSleepMinutes / 60, 1), previous: previous.avgSleepMinutes == null ? null : round(previous.avgSleepMinutes / 60, 1), unit: "h" },
    { label: "Schedule adherence", current: current.routine?.adherence ?? null, previous: previous.routine?.adherence ?? null, unit: "%" },
    { label: "Time displaced by consumption", current: current.routine ? round(current.routine.displacedMinutes / 60, 1) : null, previous: previous.routine ? round(previous.routine.displacedMinutes / 60, 1) : null, unit: "h" },
  ];

  const dataWarnings: string[] = [];
  if (current.checkinCoveragePct < 70) dataWarnings.push(`Only ${current.checkinsCompleted} of ${current.days} daily check-ins were completed (${current.checkinCoveragePct}%). Lower numbers may reflect missing records rather than change.`);
  if (previous.checkinsCompleted < current.checkinsCompleted * 0.5 && current.checkinsCompleted > 0) dataWarnings.push("The previous period has far fewer check-ins, so comparisons with it are less reliable.");
  if (current.observedDays === 0) dataWarnings.push("No sessions or check-ins were recorded in this period.");
  if (current.routine && current.routine.unrecorded > 0) dataWarnings.push(`${current.routine.unrecorded} planned block(s) have no recorded outcome; they are left out of adherence, not counted as missed.`);

  const s = inRange(d.sessions, (x) => x.session_date, start, end);
  return { period, current, previous, changes, comparison: compareSessionTypes(s, d.checkins), dataWarnings };
}
