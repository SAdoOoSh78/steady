// Builds the aggregated, de-identified data summary that is sent to the AI analysis
// service (only with explicit consent). No notes or other free text are included.

import { addDays, eachDay, weekdayIndex, weekStart, dateOfTimestamp, type ISODate } from "./dates";
import { WEEKDAYS, TRIGGER_LABEL } from "./domain";
import type { DailyCheckin, Session, UrgeEvent } from "./types";
import { compareSessionTypes } from "./analytics/comparison";
import { summariseRoutine } from "./planner/summary";
import { routineAnalytics } from "./analytics/routine";
import { categoryOf, CATEGORY_NAME } from "./analytics/severity";
import { instrumentLabel } from "./instruments";
import { GOAL_MODE_LABEL } from "./domain";
import { computeControl } from "./analytics/control";
import { evaluateGoals } from "./analytics/goals";
import { mean, pearson, round, sum } from "./analytics/stats";
import type { getAllData } from "./data";

type AllData = Awaited<ReturnType<typeof getAllData>>;

const r1 = (v: number | null) => round(v, 1);

function weekly(sessions: Session[], checkins: DailyCheckin[], start: ISODate, end: ISODate) {
  const weeks: ISODate[] = [];
  for (let w = weekStart(start); w <= end; w = addDays(w, 7)) weeks.push(w);
  return weeks.map((w) => {
    const days = eachDay(w, addDays(w, 6));
    const s = sessions.filter((x) => days.includes(x.session_date));
    const c = checkins.filter((x) => days.includes(x.checkin_date));
    return {
      week_of: w,
      checkins_completed: c.length,
      sessions: s.length,
      hours: r1(sum(s.map((x) => x.duration_minutes)) / 60),
      avg_session_min: round(mean(s.map((x) => x.duration_minutes)), 0),
      orgasm_sessions: s.filter((x) => x.session_type === "orgasm").length,
      gooning_sessions: s.filter((x) => x.session_type === "gooning").length,
      avg_difficulty_stopping: r1(mean(s.map((x) => x.difficulty_stopping))),
      sessions_over_intended: s.filter((x) => x.intended_duration != null && x.duration_minutes > x.intended_duration).length,
      checkin_avg: {
        urge: r1(mean(c.map((x) => x.urge_score))),
        intrusive_intensity: r1(mean(c.map((x) => x.intrusive_thought_score))),
        thought_frequency: r1(mean(c.map((x) => x.thought_frequency))),
        loneliness: r1(mean(c.map((x) => x.loneliness))),
        stress: r1(mean(c.map((x) => x.stress))),
        emptiness: r1(mean(c.map((x) => x.emotional_emptiness))),
        sleep_hours: r1(mean(c.map((x) => (x.sleep_duration == null ? null : x.sleep_duration / 60)))),
        sleep_quality: r1(mean(c.map((x) => x.sleep_quality))),
        study_hours: r1(mean(c.map((x) => (x.study_hours == null ? null : Number(x.study_hours))))),
      },
    };
  });
}

export function buildAiSummary(d: AllData, start: ISODate, end: ISODate, tz: string) {
  const sessions = d.sessions.filter((s) => s.session_date >= start && s.session_date <= end);
  const checkins = d.checkins.filter((c) => c.checkin_date >= start && c.checkin_date <= end);
  const urges: UrgeEvent[] = d.urges.filter((u) => { const x = dateOfTimestamp(u.occurred_at, tz); return x >= start && x <= end; });
  const inR = <T extends { assessment_date: string }>(rows: T[]) => rows.filter((r) => r.assessment_date >= start && r.assessment_date <= end);

  const byWeekday = WEEKDAYS.map((name, i) => {
    const s = sessions.filter((x) => weekdayIndex(x.session_date) === i);
    return { weekday: name, sessions: s.length, hours: r1(sum(s.map((x) => x.duration_minutes)) / 60) };
  });
  const triggers = Object.entries(TRIGGER_LABEL).map(([k, label]) => {
    const u = urges.filter((x) => x.trigger_categories.includes(k));
    return { trigger: label, urges: u.length, avg_intensity: r1(mean(u.map((x) => x.intensity))), led_to_consumption: u.filter((x) => x.resulted_in_consumption).length };
  }).filter((t) => t.urges > 0);

  const durDiff = pearson(sessions.filter((s) => s.difficulty_stopping != null).map((s) => [s.duration_minutes, s.difficulty_stopping as number]));

  const now = new Date().toISOString();
  const routineInput = { activities: d.activities, categories: d.categories, sessions: d.sessions, checkins: d.checkins, prefs: d.preferences, tz, now };
  const routine = summariseRoutine(routineInput, start, end);
  const weeksOfRoutine: ISODate[] = [];
  for (let w = weekStart(start); w <= end; w = addDays(w, 7)) weeksOfRoutine.push(w);
  const ra = routineAnalytics({ sessions, checkins: d.checkins, activities: d.activities, categories: d.categories, emotional: d.emotional, prefs: d.preferences, tz, start, end });
  const latestEstimate = d.severity.find((s) => s.overall_score != null) ?? null;

  return {
    goal_mode: GOAL_MODE_LABEL[d.preferences.goal_mode],
    period: { start, end, days: eachDay(start, end).length, checkins_completed: checkins.length, days_with_sessions: new Set(sessions.map((s) => s.session_date)).size },
    late_night_session_days: sessions.filter((s) => { const m = Number(s.start_time.slice(0, 2)) * 60 + Number(s.start_time.slice(3, 5)); return m >= 1320 || m < 300 || m + s.duration_minutes > 1440; }).length,
    routine: {
      planned_hours: r1(routine.plannedTotal / 60), completed_hours: r1(routine.completedTotal / 60), schedule_adherence_pct: routine.adherence,
      study_hours_planned: r1(routine.planned.study / 60), study_hours_done: r1(routine.completed.study / 60), work_hours_done: r1(routine.completed.work / 60),
      exercise_hours_done: r1(routine.completed.exercise / 60), displaced_by_consumption_hours: r1(routine.displacedMinutes / 60), activities_displaced: routine.displacedActivities,
      unrecorded_blocks: routine.counts.unrecorded, unavoidable_changes: routine.deviations.unavoidable,
      planned_session_hours: r1(routine.consumption.plannedMinutes / 60), planned_sessions: routine.consumption.plannedSessions, sessions_not_on_plan: routine.consumption.unplannedSessions,
      weekly_targets_minutes: { study: d.preferences.weekly_study_target_minutes, work: d.preferences.weekly_work_target_minutes, min_sleep: d.preferences.min_sleep_minutes },
      by_week: weeksOfRoutine.map((w) => { const x = summariseRoutine(routineInput, w, addDays(w, 6)); return { week_of: w, adherence_pct: x.adherence, study_hours: r1(x.completed.study / 60), displaced_hours: r1(x.displacedMinutes / 60) }; }),
      associations: ra.findings.map((f) => ({ topic: f.title, n: f.n, r: f.r ?? null, groups: f.groups ? { a: f.groups.labelA, mean_a: f.groups.meanA, b: f.groups.labelB, mean_b: f.groups.meanB, unit: f.groups.unit, notable: f.groups.meaningful } : null })),
    },
    latest_estimated_assessment: latestEstimate ? {
      date: latestEstimate.assessment_date, category: categoryOf(latestEstimate) ? CATEGORY_NAME[categoryOf(latestEstimate)!] : null, overall_0_100: Number(latestEstimate.overall_score),
      confidence: latestEstimate.confidence, formula: latestEstimate.formula_version, dimensions_0_100: latestEstimate.dimension_scores,
      kind: "personal monitoring estimate (not validated, not a diagnosis)",
    } : null,
    validated_screening: (d.screenings ?? []).filter((x) => x.kind !== "professional" && x.total != null).slice(0, 6).map((x) => ({
      instrument: instrumentLabel(x.instrument), date: x.completed_on, total: Number(x.total), cutoff: x.cutoff == null ? null : Number(x.cutoff),
      at_or_above_cutoff: x.positive, subscales: x.subscales, kind: "validated screening result (not a diagnosis)",
    })),
    professional_assessment_recorded: (d.screenings ?? []).some((x) => x.kind === "professional"),
    weekly: weekly(sessions, checkins, start, end),
    by_weekday: byWeekday,
    urge_triggers: triggers,
    urges_total: urges.length,
    urges_resisted: urges.filter((u) => u.resisted).length,
    orgasm_vs_gooning: compareSessionTypes(sessions, d.checkins).map((r) => ({
      measure: r.label, unit: r.unit, orgasm_mean: r1(r.result.meanA), gooning_mean: r1(r.result.meanB), n_orgasm: r.result.nA, n_gooning: r.result.nB,
      notable_difference: r.result.meaningful, p_value: round(r.result.pValue, 3), effect_size: round(r.result.effectSize, 2),
    })),
    correlation_duration_vs_difficulty_stopping: { r: round(durDiff, 2), n: sessions.filter((s) => s.difficulty_stopping != null).length },
    control: computeControl(d.sessions, d.goals, start, end),
    goals: evaluateGoals(d.goals.filter((g) => g.active), d.sessions, d.checkins, start, end).map((g) => ({ goal: g.title, evaluated: g.evaluated, met: g.met, detail: g.detail })),
    assessments: {
      emotional_attachment_0_10: inR(d.emotional).map((e) => ({ date: e.assessment_date, overall: Number(e.emotional_attachment_score), companionship: Number(e.companionship_score), comfort: Number(e.comfort_score), separation: Number(e.separation_score) })),
      identity_attachment_0_10: inR(d.identity).map((e) => ({ date: e.assessment_date, overall: Number(e.identity_attachment_score) })),
      dependency_0_10: inR(d.dependency).map((e) => ({ date: e.assessment_date, preoccupation: Number(e.preoccupation_score), emotional_reliance: Number(e.emotional_reliance_score), reward_comparison: Number(e.reward_comparison_score), perceived_need: Number(e.perceived_need_score) })),
      functional_impact_0_100: inR(d.functional).map((e) => ({ date: e.assessment_date, overall: e.overall_impact == null ? null : Number(e.overall_impact) })),
      estimated_assessments: d.severity.filter((s) => s.assessment_date >= start && s.assessment_date <= end).map((s) => ({ date: s.assessment_date, category: categoryOf(s) ? CATEGORY_NAME[categoryOf(s)!] : null, overall_score: s.overall_score == null ? null : Number(s.overall_score) })),
    },
  };
}
