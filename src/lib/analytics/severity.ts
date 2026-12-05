// Section 14 — Self-assessment engine. Eight separate 0-100 dimensions, five
// descriptive personal monitoring levels and explicit progression rules.
// These are personal monitoring descriptions, not validated clinical stages,
// and nothing here diagnoses any condition. Formulas: docs/FORMULAS.md.

import { addDays, daysBetween, eachDay, type ISODate } from "../dates";
import type {
  AppSettings, DailyCheckin, DependencyAssessment, EmotionalAssessment, FunctionalImpact,
  Goal, IdentityAssessment, SeverityAssessment, Session,
} from "../types";
import { computeControl } from "./control";
import { inRange, observedDates } from "./consumption";
import { clamp, mean, pct, round } from "./stats";

export const DIMENSIONS = [
  { key: "consumption_intensity", label: "Consumption intensity" },
  { key: "loss_of_control", label: "Loss of control" },
  { key: "sexual_preoccupation", label: "Sexual preoccupation" },
  { key: "emotional_attachment", label: "Emotional attachment" },
  { key: "identity_attachment", label: "Identity attachment" },
  { key: "psychological_reliance", label: "Psychological reliance" },
  { key: "disengagement_difficulty", label: "Difficulty disengaging" },
  { key: "functional_impairment", label: "Functional impairment" },
] as const;
export type DimensionKey = (typeof DIMENSIONS)[number]["key"];

export const LEVELS = [
  {
    level: 1,
    name: "Limited involvement",
    description:
      "Consumption and preoccupation are relatively limited, with little reported difficulty controlling behaviour or interference with everyday life.",
  },
  {
    level: 2,
    name: "Noticeable involvement",
    description:
      "Femdom is becoming a regular source of sexual gratification and occupies some mental attention, but reported control and everyday functioning remain relatively stable.",
  },
  {
    level: 3,
    name: "Strong involvement",
    description:
      "Consumption is frequent, sessions may be prolonged, urges are significant and the behaviour is increasingly important for emotional satisfaction.",
  },
  {
    level: 4,
    name: "High compulsive-pattern indicators",
    description:
      "Repeated unsuccessful attempts to control consumption, long sessions, persistent preoccupation, strong emotional reliance and noticeable interference with everyday responsibilities.",
  },
  {
    level: 5,
    name: "Very high impact and loss-of-control indicators",
    description:
      "Consumption is associated with substantial difficulty regulating behaviour, persistent preoccupation, strong perceived dependency and significant impairment in important areas of life.",
  },
] as const;

/** Lower bound of each level's band on the overall 0-100 score. */
export const LEVEL_BANDS = [0, 20, 40, 60, 80];

/** Extra requirements for the top two levels (both descriptions centre on control and impairment). */
export const LEVEL_GATES = {
  4: { loss_of_control: 50, functional_impairment: 40 },
  5: { loss_of_control: 70, functional_impairment: 60 },
} as const;

export interface DimensionDetail {
  key: DimensionKey;
  label: string;
  score: number | null;
  inputs: { label: string; value: number | null; note?: string }[];
  missing?: string;
}

export interface SeverityInput {
  sessions: Session[];
  checkins: DailyCheckin[];
  emotional: EmotionalAssessment[];
  identity: IdentityAssessment[];
  dependency: DependencyAssessment[];
  functional: FunctionalImpact[];
  goals: Goal[];
  previous: SeverityAssessment[];
  settings: AppSettings;
  today: ISODate;
}

export interface SeverityResult {
  windowStart: ISODate;
  windowEnd: ISODate;
  dimensions: DimensionDetail[];
  scores: Record<DimensionKey, number | null>;
  overallScore: number | null;
  /** Level the scores point to before progression rules. */
  computedLevel: number | null;
  /** Level after progression rules — what is recorded. */
  level: number | null;
  previousLevel: number | null;
  levelChanged: boolean;
  reason: string;
  sufficiency: { checkins: number; observedDays: number; dimensionsWithData: number; ok: boolean; problems: string[] };
  observations: string[];
}

function latestWithin<T extends { assessment_date: string; created_at: string }>(rows: T[], today: ISODate, maxAge: number): T | null {
  const cutoff = addDays(today, -maxAge);
  const valid = rows.filter((r) => r.assessment_date >= cutoff && r.assessment_date <= today);
  valid.sort((a, b) => b.assessment_date.localeCompare(a.assessment_date) || b.created_at.localeCompare(a.created_at));
  return valid[0] ?? null;
}

const x10 = (v: number | null | undefined) => (v == null ? null : Number(v) * 10);

function combine(inputs: { label: string; value: number | null }[]): number | null {
  const m = mean(inputs.map((i) => i.value));
  return m == null ? null : round(clamp(m), 1);
}

export function levelForScore(score: number): number {
  let lvl = 1;
  LEVEL_BANDS.forEach((b, i) => { if (score >= b) lvl = i + 1; });
  return lvl;
}

export function computeSeverity(input: SeverityInput): SeverityResult {
  const { settings: cfg, today } = input;
  const end = today;
  const start = addDays(today, -(cfg.assessmentWindowDays - 1));
  const sessions = inRange(input.sessions, (s) => s.session_date, start, end);
  const checkins = inRange(input.checkins, (c) => c.checkin_date, start, end);
  const observed = observedDates(sessions, checkins);
  const days = eachDay(start, end).length;

  const emo = latestWithin(input.emotional, today, cfg.questionnaireMaxAgeDays);
  const idn = latestWithin(input.identity, today, cfg.questionnaireMaxAgeDays);
  const dep = latestWithin(input.dependency, today, cfg.questionnaireMaxAgeDays);
  const fun = latestWithin(input.functional, today, cfg.questionnaireMaxAgeDays);
  const qMissing = (name: string) => `No ${name} assessment in the last ${cfg.questionnaireMaxAgeDays} days.`;

  const dims: DimensionDetail[] = [];

  // 1. Consumption intensity = 50% frequency + 50% volume
  {
    const consumptionDays = new Set(sessions.map((s) => s.session_date));
    checkins.filter((c) => c.consumed).forEach((c) => consumptionDays.add(c.checkin_date));
    const freq = observed.size ? pct(consumptionDays.size, observed.size) : null;
    const totalMin = sessions.reduce((a, s) => a + s.duration_minutes, 0);
    const avgDaily = observed.size ? totalMin / observed.size : null;
    const volume = avgDaily == null ? null : clamp((avgDaily / cfg.consumptionCeilingMinutes) * 100);
    const inputs = [
      { label: "Consumption days / recorded days", value: round(freq, 1), note: `${consumptionDays.size} of ${observed.size} recorded days` },
      { label: `Average daily minutes vs ${cfg.consumptionCeilingMinutes} min ceiling`, value: round(volume, 1), note: avgDaily == null ? undefined : `${Math.round(avgDaily)} min per recorded day` },
    ];
    dims.push({ key: "consumption_intensity", label: "Consumption intensity", inputs, score: freq == null || volume == null ? null : round(0.5 * freq + 0.5 * volume, 1), missing: observed.size ? undefined : "No sessions or check-ins in the window." });
  }

  // 2. Loss of control
  const control = computeControl(input.sessions, input.goals, start, end);
  {
    const inputs = [
      { label: "100 − personal control score", value: control.controlScore == null ? null : round(100 - control.controlScore, 1) },
      { label: "Difficulty stopping (sessions) ×10", value: x10(control.avgDifficultyStopping) },
      { label: "Difficulty resisting (check-ins) ×10", value: x10(round(mean(checkins.map((c) => c.urge_difficulty_resisting)), 2)) },
    ];
    dims.push({ key: "loss_of_control", label: "Loss of control", inputs, score: combine(inputs), missing: sessions.length || checkins.length ? undefined : "No sessions or check-ins in the window." });
  }

  // 3. Sexual preoccupation
  {
    const inputs = [
      { label: "Preoccupation (dependency assessment) ×10", value: x10(dep?.preoccupation_score) },
      { label: "Thought frequency (check-ins) ×10", value: x10(round(mean(checkins.map((c) => c.thought_frequency)), 2)) },
      { label: "Intrusive-thought intensity (check-ins) ×10", value: x10(round(mean(checkins.map((c) => c.intrusive_thought_score)), 2)) },
      { label: "Sexual urges (check-ins) ×10", value: x10(round(mean(checkins.map((c) => c.urge_score)), 2)) },
    ];
    dims.push({ key: "sexual_preoccupation", label: "Sexual preoccupation", inputs, score: combine(inputs) });
  }

  // 4. Emotional attachment
  dims.push({
    key: "emotional_attachment", label: "Emotional attachment",
    inputs: [{ label: "Emotional attachment score ×10", value: x10(emo?.emotional_attachment_score), note: emo ? `assessment of ${emo.assessment_date}` : undefined }],
    score: x10(emo?.emotional_attachment_score), missing: emo ? undefined : qMissing("emotional attachment"),
  });

  // 5. Identity attachment
  dims.push({
    key: "identity_attachment", label: "Identity attachment",
    inputs: [{ label: "Identity attachment score ×10", value: x10(idn?.identity_attachment_score), note: idn ? `assessment of ${idn.assessment_date}` : undefined }],
    score: x10(idn?.identity_attachment_score), missing: idn ? undefined : qMissing("identity"),
  });

  // 6. Psychological reliance
  {
    const inputs = [
      { label: "Emotional reliance ×10", value: x10(dep?.emotional_reliance_score) },
      { label: "Reward comparison ×10", value: x10(dep?.reward_comparison_score) },
      { label: "Perceived need ×10", value: x10(dep?.perceived_need_score) },
    ];
    dims.push({ key: "psychological_reliance", label: "Psychological reliance", inputs, score: combine(inputs), missing: dep ? undefined : qMissing("dependency") });
  }

  // 7. Difficulty disengaging
  {
    const withIntent = sessions.filter((s) => s.intended_duration != null);
    const inputs = [
      { label: "Difficulty stopping ×10", value: x10(control.avgDifficultyStopping) },
      { label: "% sessions where time was lost track of", value: round(pct(sessions.filter((s) => s.lost_track_of_time).length, sessions.length), 1) },
      { label: "% sessions over intended duration", value: round(pct(control.exceededIntended, withIntent.length), 1) },
      { label: "Desire to continue (after sessions) ×10", value: x10(round(mean(sessions.map((s) => s.outcome?.desire_to_continue)), 2)) },
      { label: "Desire to return (after sessions) ×10", value: x10(round(mean(sessions.map((s) => s.outcome?.desire_to_return)), 2)) },
      { label: "Difficulty redirecting thoughts (check-ins) ×10", value: x10(round(mean(checkins.map((c) => c.thought_redirect_difficulty)), 2)) },
    ];
    dims.push({ key: "disengagement_difficulty", label: "Difficulty disengaging", inputs, score: combine(inputs) });
  }

  // 8. Functional impairment
  dims.push({
    key: "functional_impairment", label: "Functional impairment",
    inputs: [{ label: "Overall functional impact", value: fun?.overall_impact == null ? null : Number(fun.overall_impact), note: fun ? `assessment of ${fun.assessment_date}` : undefined }],
    score: fun?.overall_impact == null ? null : round(Number(fun.overall_impact), 1), missing: fun ? undefined : qMissing("functional impact"),
  });

  const scores = Object.fromEntries(dims.map((d) => [d.key, d.score])) as Record<DimensionKey, number | null>;
  const withData = dims.filter((d) => d.score != null);
  const overallScore = withData.length ? round(mean(withData.map((d) => d.score)), 1) : null;

  // ---- Data sufficiency -------------------------------------------------
  const problems: string[] = [];
  if (checkins.length < cfg.minCheckins) problems.push(`${checkins.length} of the required ${cfg.minCheckins} daily check-ins in the last ${days} days.`);
  if (observed.size < cfg.minObservedDays) problems.push(`${observed.size} of the required ${cfg.minObservedDays} recorded days in the last ${days} days.`);
  if (withData.length < cfg.minDimensions) problems.push(`${withData.length} of the required ${cfg.minDimensions} dimensions have data.`);
  const ok = problems.length === 0;

  // ---- Level -------------------------------------------------------------
  let computedLevel: number | null = null;
  const gateNotes: string[] = [];
  if (overallScore != null) {
    computedLevel = levelForScore(overallScore);
    for (const lvl of [5, 4] as const) {
      if (computedLevel < lvl) continue;
      const g = LEVEL_GATES[lvl];
      const loc = scores.loss_of_control, fi = scores.functional_impairment;
      if (loc == null || fi == null || loc < g.loss_of_control || fi < g.functional_impairment) {
        gateNotes.push(`Level ${lvl} also requires loss of control ≥ ${g.loss_of_control} and functional impairment ≥ ${g.functional_impairment} (currently ${loc ?? "no data"} and ${fi ?? "no data"}).`);
        computedLevel = lvl - 1;
      }
    }
  }

  const history = [...input.previous].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const last = history.find((h) => h.overall_monitoring_level != null) ?? null;
  const previousLevel = last?.overall_monitoring_level ?? null;
  // Date of the most recent assessment where the level actually changed.
  const lastChange = history.find((h) => h.overall_monitoring_level != null && h.previous_level != null && h.overall_monitoring_level !== h.previous_level)
    ?? history.filter((h) => h.overall_monitoring_level != null).at(-1) ?? null;

  let level: number | null;
  let reason: string;
  if (!ok) {
    level = previousLevel;
    reason = previousLevel == null
      ? `No level assigned yet: not enough data. ${problems.join(" ")}`
      : `Level kept at ${previousLevel}: not enough data to re-evaluate. ${problems.join(" ")}`;
  } else if (computedLevel == null) {
    level = previousLevel;
    reason = "No dimension scores could be calculated.";
  } else if (previousLevel == null) {
    level = computedLevel;
    reason = `First level assigned: overall score ${overallScore} falls in the band for level ${computedLevel}.`;
  } else if (computedLevel === previousLevel) {
    level = previousLevel;
    reason = `Level unchanged: overall score ${overallScore} is still in the band for level ${previousLevel}.`;
  } else {
    const sinceChange = lastChange ? daysBetween(lastChange.assessment_date, today) : Infinity;
    const boundary = computedLevel > previousLevel ? LEVEL_BANDS[computedLevel - 1] : LEVEL_BANDS[previousLevel - 1];
    const margin = Math.abs((overallScore as number) - boundary);
    if (sinceChange < cfg.minDaysBetweenLevelChanges) {
      level = previousLevel;
      reason = `Level kept at ${previousLevel}: scores point to level ${computedLevel}, but the last level change was ${sinceChange} days ago (minimum ${cfg.minDaysBetweenLevelChanges}).`;
    } else if (margin < cfg.levelHysteresis) {
      level = previousLevel;
      reason = `Level kept at ${previousLevel}: overall score ${overallScore} is within ${cfg.levelHysteresis} points of the boundary (${boundary}), so the change is not yet clear.`;
    } else {
      level = computedLevel;
      const prevScores = last ? dimensionScoresOf(last) : null;
      const movers = prevScores
        ? DIMENSIONS.flatMap((d): { label: string; delta: number }[] => {
              const a = scores[d.key], b = prevScores[d.key];
              return a != null && b != null && Math.abs(a - b) >= 5 ? [{ label: d.label, delta: a - b }] : [];
            })
            .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
            .slice(0, 3)
            .map((m) => `${m.label} ${m.delta > 0 ? "+" : ""}${round(m.delta, 1)}`)
        : [];
      reason = `Level changed from ${previousLevel} to ${computedLevel}: overall score ${overallScore} (previously ${last?.overall_score ?? "—"}).${movers.length ? ` Largest changes: ${movers.join(", ")}.` : ""}`;
    }
  }
  if (gateNotes.length) reason += " " + gateNotes.join(" ");

  // ---- Observations ------------------------------------------------------
  const observations: string[] = [];
  observations.push(`Window ${start} to ${end}: ${sessions.length} sessions, ${checkins.length} check-ins, ${observed.size} of ${days} days recorded.`);
  const top = [...withData].sort((a, b) => (b.score as number) - (a.score as number)).slice(0, 2);
  if (top.length) observations.push(`Highest dimensions: ${top.map((d) => `${d.label} (${d.score})`).join(", ")}.`);
  const missingDims = dims.filter((d) => d.score == null);
  if (missingDims.length) observations.push(`No data for: ${missingDims.map((d) => d.label).join(", ")}.`);

  return {
    windowStart: start,
    windowEnd: end,
    dimensions: dims,
    scores,
    overallScore,
    computedLevel,
    level,
    previousLevel,
    levelChanged: level != null && previousLevel != null && level !== previousLevel,
    reason,
    sufficiency: { checkins: checkins.length, observedDays: observed.size, dimensionsWithData: withData.length, ok, problems },
    observations,
  };
}

export function dimensionScoresOf(a: SeverityAssessment): Record<DimensionKey, number | null> {
  return Object.fromEntries(DIMENSIONS.map((d) => [d.key, a[d.key] == null ? null : Number(a[d.key])])) as Record<DimensionKey, number | null>;
}

/** Dimensions where a decrease reflects the user's stated improvement goals (control, preoccupation, interference). */
export const IMPROVEMENT_WHEN_LOWER: DimensionKey[] = ["loss_of_control", "sexual_preoccupation", "disengagement_difficulty", "functional_impairment"];
