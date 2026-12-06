// Section 18 — Routine and consumption analytics.
// Pairs each day's consumption with the routine around it. Every result is an observation
// about association in your own records, never a claim about cause. Days without any record
// are left out rather than counted as zero.

import { addDays, dateOfTimestamp, eachDay, timeToMinutes, weekStart, type ISODate } from "../dates";
import type { Activity, ActivityCategory, DailyCheckin, EmotionalAssessment, Session, UserPreferences } from "../types";
import { actualMinutes, summariseRoutine } from "../planner/summary";
import { compareGroups, mean, pearson, round, sum } from "./stats";

export interface RoutineFinding {
  id: string;
  title: string;
  kind: "correlation" | "groups";
  n: number;
  r?: number | null;
  groups?: { labelA: string; labelB: string; meanA: number | null; meanB: number | null; nA: number; nB: number; unit: string; meaningful: boolean; pValue: number | null };
  text: string;
  points?: { x: number; y: number }[];
}

export const MIN_PAIRS = 7;

export function strength(r: number): string {
  const a = Math.abs(r);
  if (a < 0.1) return "no clear";
  if (a < 0.3) return "a weak";
  if (a < 0.5) return "a moderate";
  return "a strong";
}

export function isLateNight(s: Session): boolean {
  const st = timeToMinutes(s.start_time);
  return st >= 22 * 60 || st < 5 * 60 || st + s.duration_minutes > 1440;
}

interface Input {
  sessions: Session[];
  checkins: DailyCheckin[];
  activities: Activity[];
  categories: ActivityCategory[];
  emotional: EmotionalAssessment[];
  prefs: UserPreferences;
  tz: string;
  start: ISODate;
  end: ISODate;
  /** Limit the "study" measure to one category (otherwise all study and learning). */
  categoryId?: string | null;
}

export function routineAnalytics(input: Input) {
  const { sessions, checkins, activities, categories, prefs, tz, start, end, categoryId } = input;
  const now = new Date().toISOString();
  const ck = new Map(checkins.map((c) => [c.checkin_date, c]));
  const days = eachDay(start, end);
  const base = { activities, categories, sessions, checkins, prefs, tz, now };

  const daily = days.map((d) => {
    const ss = sessions.filter((s) => s.session_date === d);
    const day = summariseRoutine(base, d, d);
    const c = ck.get(d);
    const next = ck.get(addDays(d, 1));
    const observed = !!c || ss.length > 0 || day.counts.completed + day.counts.partial + day.counts.skipped > 0;
    // Study: the chosen category (or all study and learning) from the planner when it has recorded outcomes, else the check-in.
    const catActs = categoryId ? activities.filter((a) => a.category_id === categoryId && !a.hidden && dateOfTimestamp(a.start_datetime, tz) === d) : [];
    const catDone = catActs.map(actualMinutes).filter((v): v is number => v != null);
    const plannerStudy = categoryId ? (catDone.length ? sum(catDone) : null) : day.planned.study > 0 || day.completed.study > 0 ? day.completed.study : null;
    const study = plannerStudy ?? (!categoryId && c?.study_hours != null ? Number(c.study_hours) * 60 : null);
    const work = day.completed.work > 0 ? day.completed.work : c?.work_hours != null ? Number(c.work_hours) * 60 : null;
    return {
      date: d,
      observed,
      consumption: observed ? sum(ss.map((s) => s.duration_minutes)) : null,
      sessions: ss.length,
      late: ss.some(isLateNight),
      gooning: ss.some((s) => s.session_type === "gooning"),
      study,
      work,
      sleepAfter: next?.sleep_duration ?? null,
      sleepQualityAfter: next?.sleep_quality ?? null,
      concentrationNext: next?.concentration ?? null,
      fatigueNext: next?.fatigue ?? null,
      adherence: day.adherence,
    };
  });

  const findings: RoutineFinding[] = [];
  const corr = (id: string, title: string, xs: [number | null, number | null][], what: string, unitX: string, unitY: string) => {
    const pairs = xs.filter((p): p is [number, number] => p[0] != null && p[1] != null);
    const r = pairs.length >= MIN_PAIRS ? pearson(pairs) : null;
    findings.push({
      id, title, kind: "correlation", n: pairs.length, r: round(r, 2),
      points: pairs.map(([x, y]) => ({ x: round(x, 1)!, y: round(y, 1)! })),
      text: r == null
        ? `Not enough data yet (${pairs.length} of ${MIN_PAIRS} days with both values).`
        : `Over ${pairs.length} days there is ${strength(r)} ${r > 0 ? "positive" : "negative"} association (r = ${round(r, 2)}) between ${what}. Axes: ${unitX} vs ${unitY}. This describes your records; it does not show that one causes the other.`,
    });
  };
  const groups = (id: string, title: string, a: number[], b: number[], labelA: string, labelB: string, unit: string, what: string) => {
    const g = compareGroups(a, b);
    findings.push({
      id, title, kind: "groups", n: a.length + b.length,
      groups: { labelA, labelB, meanA: round(g.meanA, 1), meanB: round(g.meanB, 1), nA: g.nA, nB: g.nB, unit, meaningful: g.meaningful, pValue: round(g.pValue, 3) },
      text: g.meanA == null || g.meanB == null || g.nA < 5 || g.nB < 5
        ? g.note
        : `${what}: ${round(g.meanA, 1)}${unit} after ${labelA.toLowerCase()} vs ${round(g.meanB, 1)}${unit} otherwise (${g.nA} and ${g.nB} days). ${g.note}`,
    });
  };

  corr("study", "Consumption vs study time (same day)", daily.map((d) => [d.consumption, d.study]), "minutes of consumption and minutes of study on the same day", "consumption (min)", "study (min)");
  corr("sleep", "Consumption vs sleep that night", daily.map((d) => [d.consumption, d.sleepAfter]), "consumption on a day and the sleep recorded the following morning", "consumption (min)", "sleep (min)");
  const lateRelevant = daily.filter((d) => d.observed);
  groups("late-concentration", "Late-night sessions vs next-day concentration",
    lateRelevant.filter((d) => d.late && d.concentrationNext != null).map((d) => d.concentrationNext!),
    lateRelevant.filter((d) => !d.late && d.concentrationNext != null).map((d) => d.concentrationNext!),
    "A late-night session", "No late-night session", "/10", "Next-day concentration");
  groups("late-sleep", "Late-night sessions vs sleep quality",
    lateRelevant.filter((d) => d.late && d.sleepQualityAfter != null).map((d) => d.sleepQualityAfter!),
    lateRelevant.filter((d) => !d.late && d.sleepQualityAfter != null).map((d) => d.sleepQualityAfter!),
    "A late-night session", "No late-night session", "/10", "Sleep quality that night");
  groups("gooning-fatigue", "Gooning sessions vs next-day fatigue",
    lateRelevant.filter((d) => d.gooning && d.fatigueNext != null).map((d) => d.fatigueNext!),
    lateRelevant.filter((d) => !d.gooning && d.fatigueNext != null).map((d) => d.fatigueNext!),
    "A gooning session", "No gooning session", "/10", "Next-day tiredness");

  // Weekly: number of sessions vs study + work hours.
  const weeks: ISODate[] = [];
  for (let w = weekStart(start); w <= end; w = addDays(w, 7)) weeks.push(w);
  const weekly = weeks.map((w) => {
    const ds = daily.filter((d) => d.date >= w && d.date <= addDays(w, 6));
    const recorded = ds.filter((d) => d.observed).length;
    const prod = ds.filter((d) => d.study != null || d.work != null);
    return {
      week: w,
      recorded,
      sessions: recorded >= 4 ? sum(ds.map((d) => d.sessions)) : null,
      productivity: prod.length >= 4 ? round(sum(prod.map((d) => (d.study ?? 0) + (d.work ?? 0))) / 60, 1) : null,
    };
  });
  {
    const pairs = weekly.filter((w) => w.sessions != null && w.productivity != null).map((w) => [w.sessions!, w.productivity!] as [number, number]);
    const r = pairs.length >= 4 ? pearson(pairs) : null;
    findings.push({
      id: "weekly-productivity", title: "Sessions per week vs weekly study and work hours", kind: "correlation", n: pairs.length, r: round(r, 2),
      points: pairs.map(([x, y]) => ({ x, y })),
      text: r == null ? `Not enough complete weeks yet (${pairs.length} of 4 with at least 4 recorded days).` : `Across ${pairs.length} weeks: ${strength(r)} ${r > 0 ? "positive" : "negative"} association (r = ${round(r, 2)}) between the number of sessions and study + work hours. Few weeks make this uncertain.`,
    });
  }

  // Emotional attachment vs schedule adherence in the 14 days before each assessment.
  const emoPairs = input.emotional
    .filter((e) => e.assessment_date >= start && e.assessment_date <= end)
    .map((e) => {
      const s = summariseRoutine(base, addDays(e.assessment_date, -13), e.assessment_date);
      return { date: e.assessment_date, attachment: Number(e.emotional_attachment_score), adherence: s.adherence };
    })
    .filter((p) => p.adherence != null);
  {
    const r = emoPairs.length >= 4 ? pearson(emoPairs.map((p) => [p.attachment, p.adherence!])) : null;
    findings.push({
      id: "attachment-adherence", title: "Emotional attachment vs schedule adherence", kind: "correlation", n: emoPairs.length, r: round(r, 2),
      points: emoPairs.map((p) => ({ x: p.attachment, y: p.adherence! })),
      text: r == null ? `Needs at least 4 emotional assessments with planner outcomes in the 14 days before them (have ${emoPairs.length}).` : `${strength(r)} ${r > 0 ? "positive" : "negative"} association (r = ${round(r, 2)}) over ${emoPairs.length} assessments. Association only.`,
    });
  }

  const adherenceSeries = daily.map((d) => ({ key: d.date, adherence: d.adherence }));
  const summary = {
    observedDays: daily.filter((d) => d.observed).length,
    days: days.length,
    lateNightDays: daily.filter((d) => d.late).length,
    avgAdherence: round(mean(daily.map((d) => d.adherence)), 0),
  };
  return { daily, weekly, findings, adherenceSeries, summary };
}
