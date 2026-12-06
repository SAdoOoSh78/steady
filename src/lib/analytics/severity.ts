// Section 15 — Estimated assessment (formula version severity-v2).
//
// Fourteen separate 0-100 dimensions plus an overall estimate, five descriptive
// categories, progression rules, a confidence level and a written report.
// These are self-monitoring estimates. They are not a validated clinical instrument,
// are not a screening result and never establish a diagnosis. Every formula is
// listed in docs/FORMULAS.md, and each saved assessment records the formula version
// it was computed with, so changing a formula never rewrites history.

import { addDays, daysBetween, eachDay, dateOfTimestamp, type ISODate } from "../dates";
import type {
  AppSettings, AssessmentReport, ControlAssessment, DailyCheckin, DependencyAssessment, EmotionalAssessment, FunctionalImpact,
  Goal, GoalMode, IdentityAssessment, IntrusiveThought, ReportPoint, SeverityAssessment, SeverityCategory, Session, UrgeEvent,
} from "../types";
import { computeControl } from "./control";
import { inRange, observedDates } from "./consumption";
import { evaluateGoals } from "./goals";
import { clamp, mean, pct, round } from "./stats";

export const FORMULA_VERSION = "severity-v2";

export const DIMENSIONS = [
  { key: "consumption_intensity", label: "Consumption intensity", weight: 1.5 },
  { key: "sexual_preoccupation", label: "Sexual preoccupation", weight: 1.5 },
  { key: "compulsive_pattern", label: "Compulsive-pattern indicators", weight: 2 },
  { key: "loss_of_control", label: "Loss of control", weight: 2 },
  { key: "difficulty_stopping", label: "Difficulty stopping", weight: 1.5 },
  { key: "control_attempts", label: "Repeated unsuccessful control attempts", weight: 1.5 },
  { key: "emotional_attachment", label: "Emotional attachment", weight: 0.5 },
  { key: "companionship_reliance", label: "Companionship reliance", weight: 0.5 },
  { key: "identity_attachment", label: "Identity attachment", weight: 0.5 },
  { key: "psychological_reliance", label: "Psychological reliance", weight: 1 },
  { key: "perceived_dependency", label: "Perceived dependency", weight: 1 },
  { key: "gooning_continuation", label: "Gooning-related continuation", weight: 1 },
  { key: "intrusive_thoughts", label: "Intrusive thoughts", weight: 1 },
  { key: "functional_impairment", label: "Functional impairment", weight: 2 },
] as const;
export type DimensionKey = (typeof DIMENSIONS)[number]["key"];
export const DIMENSION_LABEL = Object.fromEntries(DIMENSIONS.map((d) => [d.key, d.label])) as Record<DimensionKey, string>;

/** Dimensions that describe attachment rather than control or harm: changes are shown as higher/lower, not better/worse. */
export const NEUTRAL_DIMENSIONS: DimensionKey[] = ["emotional_attachment", "companionship_reliance", "identity_attachment"];
export const IMPROVEMENT_WHEN_LOWER: DimensionKey[] = DIMENSIONS.map((d) => d.key).filter((k) => !NEUTRAL_DIMENSIONS.includes(k));

export const LEVELS = [
  { level: 1, key: "minimal", name: "Minimal indicators", description: "Little reported preoccupation, limited consumption and no substantial difficulty controlling behaviour." },
  { level: 2, key: "mild", name: "Mild indicators", description: "Some regular consumption and attachment, but relatively limited loss of control and functional interference." },
  { level: 3, key: "moderate", name: "Moderate indicators", description: "Increasing preoccupation, prolonged sessions, noticeable difficulty maintaining limits or emerging interference with daily life." },
  { level: 4, key: "high", name: "High indicators", description: "Repeated unsuccessful attempts to control consumption, significant urges, strong attachment and noticeable functional impairment." },
  { level: 5, key: "very_high", name: "Very high indicators", description: "Persistent difficulty regulating consumption, substantial preoccupation, strong psychological reliance and serious interference with important life responsibilities." },
] as const satisfies readonly { level: number; key: SeverityCategory; name: string; description: string }[];

export const CATEGORY_NAME = Object.fromEntries(LEVELS.map((l) => [l.key, l.name])) as Record<SeverityCategory, string>;

/** Lower bound of each category's band on the 0-100 scale. */
export const LEVEL_BANDS = [0, 20, 40, 60, 80];

/** The top two categories centre on control and interference with life, so they need both. */
export const LEVEL_GATES = {
  4: { control: 50, functional_impairment: 40 },
  5: { control: 70, functional_impairment: 60 },
} as const;

export function levelForScore(score: number): number {
  let lvl = 1;
  LEVEL_BANDS.forEach((b, i) => { if (score >= b) lvl = i + 1; });
  return lvl;
}

export function bandName(score: number | null | undefined): string {
  if (score == null) return "no data";
  return ["minimal", "mild", "moderate", "high", "very high"][levelForScore(score) - 1];
}

export interface DimensionInput {
  label: string;
  value: number | null;
  note?: string;
}

export interface DimensionDetail {
  key: DimensionKey;
  label: string;
  weight: number;
  score: number | null;
  inputs: DimensionInput[];
  missing?: string;
}

export interface SeverityInput {
  sessions: Session[];
  checkins: DailyCheckin[];
  urges: UrgeEvent[];
  thoughts: IntrusiveThought[];
  emotional: EmotionalAssessment[];
  identity: IdentityAssessment[];
  dependency: DependencyAssessment[];
  functional: FunctionalImpact[];
  controls: ControlAssessment[];
  goals: Goal[];
  previous: SeverityAssessment[];
  settings: AppSettings;
  goalMode: GoalMode;
  today: ISODate;
  tz: string;
  /** Minimum sleep target from the planner preferences (default 6 hours). */
  minSleepMinutes?: number;
  /** Planner figures for the window, when the planner is used. */
  schedule?: { adherence: number | null; baseMinutes: number; displacedMinutes: number } | null;
}

export interface SeverityResult {
  formulaVersion: string;
  windowStart: ISODate;
  windowEnd: ISODate;
  dimensions: DimensionDetail[];
  scores: Record<DimensionKey, number | null>;
  overallScore: number | null;
  computedLevel: number | null;
  level: number | null;
  category: SeverityCategory | null;
  previousLevel: number | null;
  levelChanged: boolean;
  reason: string;
  confidence: { level: "low" | "moderate" | "high"; score: number; parts: { label: string; value: number }[] };
  sufficiency: { checkins: number; observedDays: number; dimensionsWithData: number; ok: boolean; problems: string[] };
  report: AssessmentReport;
  observations: string[];
}

// ---------------------------------------------------------------------------

function latestWithin<T extends { assessment_date: string; created_at: string }>(rows: T[], today: ISODate, maxAge: number): T | null {
  const cutoff = addDays(today, -maxAge);
  const valid = rows.filter((r) => r.assessment_date >= cutoff && r.assessment_date <= today);
  valid.sort((a, b) => b.assessment_date.localeCompare(a.assessment_date) || b.created_at.localeCompare(a.created_at));
  return valid[0] ?? null;
}

const x10 = (v: number | null | undefined) => (v == null ? null : round(Number(v) * 10, 1));
const avg10 = (xs: (number | null | undefined)[]) => x10(round(mean(xs), 2));
const share = (part: number, whole: number, minWhole = 1) => (whole >= minWhole ? round(pct(part, whole), 1) : null);
const scaled = (v: number, full: number) => round(clamp((v / full) * 100), 1);

function combine(inputs: DimensionInput[]): number | null {
  const m = mean(inputs.map((i) => i.value));
  return m == null ? null : round(clamp(m), 1);
}

export function computeSeverity(input: SeverityInput): SeverityResult {
  const { settings: cfg, today, tz } = input;
  const end = today;
  const start = addDays(today, -(cfg.assessmentWindowDays - 1));
  const days = eachDay(start, end).length;
  const sessions = inRange(input.sessions, (s) => s.session_date, start, end);
  const checkins = inRange(input.checkins, (c) => c.checkin_date, start, end);
  const urges = input.urges.filter((u) => { const d = dateOfTimestamp(u.occurred_at, tz); return d >= start && d <= end; });
  const thoughts = input.thoughts.filter((t) => { const d = dateOfTimestamp(t.occurred_at, tz); return d >= start && d <= end; });
  const observed = observedDates(sessions, checkins);
  const withIntent = sessions.filter((s) => s.intended_duration != null);
  const outcomes = sessions.map((s) => s.outcome).filter(Boolean);

  const maxAge = cfg.questionnaireMaxAgeDays;
  const emo = latestWithin(input.emotional, today, maxAge);
  const idn = latestWithin(input.identity, today, maxAge);
  const dep = latestWithin(input.dependency, today, maxAge);
  const fun = latestWithin(input.functional, today, maxAge);
  const snapshots = input.controls.filter((c) => c.period_end >= start && c.assessment_date <= end);
  const lastSnapshot = latestWithin(snapshots, today, cfg.assessmentWindowDays);
  const qMissing = (name: string) => `No ${name} assessment in the last ${maxAge} days.`;
  const control = computeControl(input.sessions, input.goals, start, end);

  const dims: DimensionDetail[] = [];
  const push = (key: DimensionKey, inputs: DimensionInput[], missing?: string) => {
    const d = DIMENSIONS.find((x) => x.key === key)!;
    const score = combine(inputs);
    dims.push({ key, label: d.label, weight: d.weight, inputs, score, missing: score == null ? missing ?? "No data for this dimension in the window." : undefined });
  };

  // 1. Consumption intensity
  {
    const consumptionDays = new Set(sessions.map((s) => s.session_date));
    checkins.filter((c) => c.consumed).forEach((c) => consumptionDays.add(c.checkin_date));
    const totalMin = sessions.reduce((a, s) => a + s.duration_minutes, 0);
    const avgDaily = observed.size ? totalMin / observed.size : null;
    push("consumption_intensity", [
      { label: "Consumption days / recorded days (%)", value: share(consumptionDays.size, observed.size), note: `${consumptionDays.size} of ${observed.size} recorded days` },
      { label: `Average minutes per recorded day vs ${cfg.consumptionCeilingMinutes} min`, value: avgDaily == null ? null : scaled(avgDaily, cfg.consumptionCeilingMinutes), note: avgDaily == null ? undefined : `${Math.round(avgDaily)} min per recorded day` },
      { label: "Sessions of 3 hours or longer (%)", value: share(sessions.filter((s) => s.duration_minutes >= 180).length, sessions.length) },
    ], "No sessions or check-ins in the window.");
  }

  // 2. Sexual preoccupation
  {
    const perDay = urges.length && observed.size ? urges.length / observed.size : null;
    push("sexual_preoccupation", [
      { label: "Preoccupation (dependency assessment) ×10", value: x10(dep?.preoccupation_score) },
      { label: "Sexual urges (check-ins) ×10", value: avg10(checkins.map((c) => c.urge_score)) },
      { label: "Desire to enter the femdom world (check-ins) ×10", value: avg10(checkins.map((c) => c.urge_enter_world)) },
      { label: "Logged urge intensity ×10", value: avg10(urges.map((u) => u.intensity)) },
      { label: "Logged urges per recorded day (3 or more = 100)", value: perDay == null ? null : scaled(perDay, 3), note: urges.length ? `${urges.length} urges` : undefined },
    ]);
  }

  // 3. Compulsive-pattern indicators (behavioural signs only)
  {
    const consumptionDays = new Map<string, number>();
    sessions.forEach((s) => consumptionDays.set(s.session_date, (consumptionDays.get(s.session_date) ?? 0) + 1));
    const multi = [...consumptionDays.values()].filter((n) => n >= 2).length;
    push("compulsive_pattern", [
      { label: "Sessions over the intended duration (%)", value: share(control.exceededIntended, withIntent.length), note: `${control.exceededIntended} of ${withIntent.length} with an intention` },
      { label: "Consumption days with 2 or more sessions (%)", value: share(multi, consumptionDays.size) },
      { label: "Sessions where track of time was lost (%)", value: share(sessions.filter((s) => s.lost_track_of_time).length, sessions.length) },
      { label: "Logged urges that led to consumption (%)", value: share(urges.filter((u) => u.resulted_in_consumption).length, urges.length, 3) },
      { label: "Sessions continued despite a cost to sleep, plans, study or work (%)", value: share(sessions.filter((s) => s.sacrificed_sleep || s.cancelled_plans || s.postponed_study_work).length, sessions.length) },
    ]);
  }

  // 4. Loss of control
  {
    const selfRated = lastSnapshot ? (lastSnapshot.answers_json as { selfRatedDifficulty?: number | null }).selfRatedDifficulty : null;
    push("loss_of_control", [
      { label: "100 − personal control score", value: control.controlScore == null ? null : round(100 - control.controlScore, 1), note: control.sessions ? `${control.sessions} sessions` : undefined },
      { label: "Difficulty resisting (check-ins) ×10", value: avg10(checkins.map((c) => c.urge_difficulty_resisting)) },
      { label: "Self-rated difficulty staying in control (snapshot) ×10", value: x10(selfRated), note: lastSnapshot ? `snapshot of ${lastSnapshot.assessment_date}` : undefined },
    ]);
  }

  // 5. Difficulty stopping
  {
    const avgAttempts = sessions.length ? sessions.reduce((a, s) => a + (s.stop_attempts ?? 0), 0) / sessions.length : null;
    push("difficulty_stopping", [
      { label: "Difficulty stopping (sessions) ×10", value: x10(control.avgDifficultyStopping) },
      { label: "Desire to continue (after sessions) ×10", value: avg10(outcomes.map((o) => o!.desire_to_continue)) },
      { label: "Unsuccessful stop attempts per session (3 or more = 100)", value: avgAttempts == null ? null : scaled(avgAttempts, 3) },
      { label: "Sessions where stopping was postponed (%)", value: share(control.postponedStopping, sessions.length) },
    ]);
  }

  // 6. Repeated unsuccessful control attempts
  {
    const attempts = snapshots.reduce((a, c) => a + (c.unsuccessful_control_attempts ?? 0), 0);
    const reductions = snapshots.reduce((a, c) => a + (c.reduction_attempts ?? 0), 0);
    const returned = snapshots.reduce((a, c) => a + (c.returned_after_attempt ?? 0), 0);
    const goalResults = evaluateGoals(input.goals.filter((g) => g.active), input.sessions, input.checkins, start, end).filter((g) => g.evaluated > 0);
    const goalSuccess = mean(goalResults.map((g) => g.successRate));
    push("control_attempts", [
      { label: "Unsuccessful attempts to cut down or stop (4 or more = 100)", value: snapshots.length ? scaled(attempts, 4) : null, note: snapshots.length ? `${attempts} in ${snapshots.length} snapshot(s)` : undefined },
      { label: "Returned after a reduction attempt (%)", value: share(returned, reductions), note: reductions ? `${returned} of ${reductions}` : undefined },
      { label: "Personal goals not met (%)", value: goalSuccess == null ? null : round(100 - goalSuccess, 1), note: goalResults.length ? `${goalResults.length} goal(s) evaluated` : undefined },
      { label: "Sessions that broke a personal commitment (%)", value: share(control.commitmentsBroken, sessions.length) },
    ], "No control snapshots, goals or sessions in the window.");
  }

  // 7. Emotional attachment
  push("emotional_attachment", [
    { label: "Emotional attachment score ×10", value: x10(emo?.emotional_attachment_score), note: emo ? `assessment of ${emo.assessment_date}` : undefined },
  ], qMissing("emotional attachment"));

  // 8. Companionship reliance
  {
    const withMot = sessions.filter((s) => s.motivations.length > 0);
    const r4 = dep ? (dep.answers_json as Record<string, number>).r4 : null;
    push("companionship_reliance", [
      { label: "Companionship score ×10", value: x10(emo?.companionship_score) },
      { label: "'Fulfils my need for companionship' ×10", value: x10(r4) },
      { label: "Sessions motivated by companionship, loneliness or comfort (%)", value: share(withMot.filter((s) => s.motivations.some((m) => m === "companionship" || m === "loneliness" || m === "emotional_comfort")).length, withMot.length, 3) },
    ], qMissing("emotional attachment or dependency"));
  }

  // 9. Identity attachment
  push("identity_attachment", [
    { label: "Identity attachment score ×10", value: x10(idn?.identity_attachment_score), note: idn ? `assessment of ${idn.assessment_date}` : undefined },
  ], qMissing("identity"));

  // 10. Psychological reliance
  push("psychological_reliance", [
    { label: "Emotional reliance ×10", value: x10(dep?.emotional_reliance_score) },
    { label: "Reward comparison ×10", value: x10(dep?.reward_comparison_score) },
    { label: "Emotional comfort score ×10", value: x10(emo?.comfort_score) },
    { label: "Desire for emotional comfort (check-ins) ×10", value: avg10(checkins.map((c) => c.urge_emotional_comfort)) },
  ], qMissing("dependency"));

  // 11. Perceived dependency
  push("perceived_dependency", [
    { label: "Perceived need ×10", value: x10(dep?.perceived_need_score) },
    { label: "Emotional separation ×10", value: x10(emo?.separation_score) },
  ], qMissing("dependency or emotional attachment"));

  // 12. Gooning-related continuation
  {
    const goon = sessions.filter((s) => s.session_type === "gooning");
    const go = goon.map((s) => s.outcome).filter(Boolean);
    const goonIntent = goon.filter((s) => s.intended_duration != null);
    push("gooning_continuation", goon.length ? [
      { label: "Desire to return (gooning) ×10", value: avg10(go.map((o) => o!.desire_to_return)) },
      { label: "Desire to continue (gooning) ×10", value: avg10(go.map((o) => o!.desire_to_continue)) },
      { label: "Wanting more stimulation and time ×10", value: avg10(go.map((o) => o!.want_more_stimulation)) },
      { label: "Missing the fantasy world ×10", value: avg10(go.map((o) => o!.missing_fantasy_world)) },
      { label: "Gooning sessions over the intended duration (%)", value: share(goonIntent.filter((s) => s.duration_minutes > (s.intended_duration as number)).length, goonIntent.length) },
    ] : [], "No gooning sessions in the window — not scored (not treated as zero).");
  }

  // 13. Intrusive thoughts
  push("intrusive_thoughts", [
    { label: "Intrusive-thought intensity (check-ins) ×10", value: avg10(checkins.map((c) => c.intrusive_thought_score)) },
    { label: "Thought frequency (check-ins) ×10", value: avg10(checkins.map((c) => c.thought_frequency)) },
    { label: "Difficulty redirecting attention ×10", value: avg10(checkins.map((c) => c.thought_redirect_difficulty)) },
    { label: "Interference with other activities ×10", value: avg10(checkins.map((c) => c.thought_interference)) },
    { label: "Logged intrusive-thought intensity ×10", value: avg10(thoughts.map((t) => t.intensity)) },
  ]);

  // 14. Functional impairment
  {
    const answered = checkins.filter((c) => c.interfered_commitments != null);
    const sch = input.schedule && input.schedule.baseMinutes >= 120 ? input.schedule : null;
    push("functional_impairment", [
      { label: "Overall functional impact", value: fun?.overall_impact == null ? null : round(Number(fun.overall_impact), 1), note: fun ? `assessment of ${fun.assessment_date}` : undefined },
      { label: "Sessions that cost sleep or postponed study/work (%)", value: share(sessions.filter((s) => s.sacrificed_sleep || s.postponed_study_work).length, sessions.length) },
      { label: "Check-ins reporting interference with commitments (%)", value: share(answered.filter((c) => c.interfered_commitments).length, answered.length, 3) },
      { label: "Planned time displaced by consumption (%)", value: sch ? share(sch.displacedMinutes, sch.baseMinutes) : null, note: sch ? `${sch.displacedMinutes} of ${sch.baseMinutes} planned min` : undefined },
    ]);
  }

  const scores = Object.fromEntries(dims.map((d) => [d.key, d.score])) as Record<DimensionKey, number | null>;
  const withData = dims.filter((d) => d.score != null);
  const wSum = withData.reduce((a, d) => a + d.weight, 0);
  const overallScore = wSum ? round(withData.reduce((a, d) => a + (d.score as number) * d.weight, 0) / wSum, 1) : null;

  // ---- Data sufficiency & confidence ------------------------------------
  const problems: string[] = [];
  if (checkins.length < cfg.minCheckins) problems.push(`${checkins.length} of the required ${cfg.minCheckins} daily check-ins in the last ${days} days.`);
  if (observed.size < cfg.minObservedDays) problems.push(`${observed.size} of the required ${cfg.minObservedDays} recorded days in the last ${days} days.`);
  if (withData.length < cfg.minDimensions) problems.push(`${withData.length} of the required ${cfg.minDimensions} dimensions have data.`);
  const ok = problems.length === 0;

  const fresh = [emo, idn, dep, fun].filter(Boolean).length;
  const confParts = [
    { label: "Dimensions with data", value: round(pct(withData.length, DIMENSIONS.length), 0)! },
    { label: "Check-in coverage (75% of days = full)", value: round(clamp(pct(checkins.length, Math.max(1, days * 0.75)) ?? 0), 0)! },
    { label: "Recorded days", value: round(pct(observed.size, days), 0)! },
    { label: "Recent questionnaires (4)", value: round(pct(fresh, 4), 0)! },
  ];
  const confScore = round(mean(confParts.map((p) => p.value)), 0)!;
  const confidence = { level: (confScore >= 75 ? "high" : confScore >= 50 ? "moderate" : "low") as "low" | "moderate" | "high", score: confScore, parts: confParts };

  // ---- Category with gates and progression rules ------------------------
  let computedLevel: number | null = null;
  const gateNotes: string[] = [];
  const controlSignal = Math.max(scores.loss_of_control ?? -1, scores.control_attempts ?? -1, scores.difficulty_stopping ?? -1);
  if (overallScore != null) {
    computedLevel = levelForScore(overallScore);
    for (const lvl of [5, 4] as const) {
      if (computedLevel < lvl) continue;
      const g = LEVEL_GATES[lvl];
      const fi = scores.functional_impairment;
      if (controlSignal < g.control || fi == null || fi < g.functional_impairment) {
        gateNotes.push(`"${LEVELS[lvl - 1].name}" also requires a control-related dimension ≥ ${g.control} and functional impairment ≥ ${g.functional_impairment} (currently ${controlSignal < 0 ? "no data" : controlSignal} and ${fi ?? "no data"}).`);
        computedLevel = lvl - 1;
      }
    }
  }

  const history = [...input.previous].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const last = history.find((h) => h.overall_monitoring_level != null) ?? null;
  const previousLevel = last?.overall_monitoring_level ?? null;
  const lastChange = history.find((h) => h.overall_monitoring_level != null && h.previous_level != null && h.overall_monitoring_level !== h.previous_level)
    ?? history.filter((h) => h.overall_monitoring_level != null).at(-1) ?? null;
  const nameOf = (l: number) => LEVELS[l - 1].name;

  let level: number | null;
  let reason: string;
  if (!ok) {
    level = previousLevel;
    reason = previousLevel == null
      ? `No estimate assigned yet: not enough data. ${problems.join(" ")}`
      : `Kept at "${nameOf(previousLevel)}": not enough data to re-evaluate. ${problems.join(" ")}`;
  } else if (computedLevel == null) {
    level = previousLevel;
    reason = "No dimension scores could be calculated.";
  } else if (previousLevel == null) {
    level = computedLevel;
    reason = `First estimate: overall score ${overallScore} falls in the "${nameOf(computedLevel)}" band.`;
  } else if (computedLevel === previousLevel) {
    level = previousLevel;
    reason = `Unchanged: overall score ${overallScore} is still in the "${nameOf(previousLevel)}" band.`;
  } else {
    const sinceChange = lastChange ? daysBetween(lastChange.assessment_date, today) : Infinity;
    const boundary = computedLevel > previousLevel ? LEVEL_BANDS[computedLevel - 1] : LEVEL_BANDS[previousLevel - 1];
    const margin = Math.abs((overallScore as number) - boundary);
    if (sinceChange < cfg.minDaysBetweenLevelChanges) {
      level = previousLevel;
      reason = `Kept at "${nameOf(previousLevel)}": scores point to "${nameOf(computedLevel)}", but the last change was ${sinceChange} days ago (minimum ${cfg.minDaysBetweenLevelChanges}).`;
    } else if (margin < cfg.levelHysteresis) {
      level = previousLevel;
      reason = `Kept at "${nameOf(previousLevel)}": overall score ${overallScore} is within ${cfg.levelHysteresis} points of the boundary (${boundary}), so the change is not yet clear.`;
    } else {
      level = computedLevel;
      reason = `Changed from "${nameOf(previousLevel)}" to "${nameOf(computedLevel)}": overall score ${overallScore} (previously ${last?.overall_score ?? "—"}).`;
    }
  }
  if (gateNotes.length) reason += " " + gateNotes.join(" ");

  const report = buildReport({ dims, scores, overallScore, level, confidence, problems, input, sessions, checkins, urges, withIntent, control, last, start, end, days, observed: observed.size, emo, idn, dep, fun });

  const observations = [
    `Window ${start} to ${end}: ${sessions.length} sessions, ${checkins.length} check-ins, ${urges.length} logged urges, ${observed.size} of ${days} days recorded.`,
    ...report.warnings.slice(0, 3).map((w) => w.text),
  ];

  return {
    formulaVersion: FORMULA_VERSION,
    windowStart: start,
    windowEnd: end,
    dimensions: dims,
    scores,
    overallScore,
    computedLevel,
    level,
    category: level == null ? null : LEVELS[level - 1].key,
    previousLevel,
    levelChanged: level != null && previousLevel != null && level !== previousLevel,
    reason,
    confidence,
    sufficiency: { checkins: checkins.length, observedDays: observed.size, dimensionsWithData: withData.length, ok, problems },
    report,
    observations,
  };
}

// ---------------------------------------------------------------------------
// Written report
// ---------------------------------------------------------------------------

function listJoin(xs: string[]): string {
  if (xs.length <= 1) return xs.join("");
  return `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;
}

export function directionOf(key: string, previous: number | null, current: number | null): AssessmentReport["changes"][number]["direction"] {
  if (previous == null || current == null) return "unknown";
  const d = current - previous;
  if (Math.abs(d) < 5) return "stable";
  if (NEUTRAL_DIMENSIONS.includes(key as DimensionKey)) return d > 0 ? "higher" : "lower";
  return d < 0 ? "improving" : "worsening";
}

/** Plain-language trend that never treats lower consumption alone as overall improvement. */
export function overallTrend(changes: AssessmentReport["changes"]): string | null {
  const known = changes.filter((c) => c.direction !== "unknown");
  if (!known.length) return null;
  const imp = known.filter((c) => c.direction === "improving");
  const wor = known.filter((c) => c.direction === "worsening");
  if (imp.length === 1 && imp[0].dimension === "consumption_intensity" && wor.length === 0)
    return "Consumption intensity decreased, but no other dimension changed. Lower consumption alone is not treated as an overall improvement.";
  if (imp.length && !wor.length) return `Improving in ${imp.length} dimension(s) (${listJoin(imp.map((c) => c.label.toLowerCase()))}); none worsened.`;
  if (wor.length && !imp.length) return `Worsening in ${wor.length} dimension(s) (${listJoin(wor.map((c) => c.label.toLowerCase()))}); none improved.`;
  if (imp.length && wor.length) return `Mixed: ${imp.length} improving (${listJoin(imp.map((c) => c.label.toLowerCase()))}) and ${wor.length} worsening (${listJoin(wor.map((c) => c.label.toLowerCase()))}).`;
  return "Stable: no dimension changed by 5 points or more.";
}

interface ReportCtx {
  dims: DimensionDetail[];
  scores: Record<DimensionKey, number | null>;
  overallScore: number | null;
  level: number | null;
  confidence: SeverityResult["confidence"];
  problems: string[];
  input: SeverityInput;
  sessions: Session[];
  checkins: DailyCheckin[];
  urges: UrgeEvent[];
  withIntent: Session[];
  control: ReturnType<typeof computeControl>;
  last: SeverityAssessment | null;
  start: ISODate;
  end: ISODate;
  days: number;
  observed: number;
  emo: EmotionalAssessment | null;
  idn: IdentityAssessment | null;
  dep: DependencyAssessment | null;
  fun: FunctionalImpact | null;
}

function buildReport(c: ReportCtx): AssessmentReport {
  const { dims, scores, input } = c;
  const mode = input.goalMode;
  const strongest = (d: DimensionDetail) => d.inputs.filter((i) => i.value != null).sort((a, b) => (b.value as number) - (a.value as number)).slice(0, 2)
    .map((i) => `${i.label}: ${round(i.value, 1)}${i.note ? ` (${i.note})` : ""}`).join("; ");
  const weakest = (d: DimensionDetail) => d.inputs.filter((i) => i.value != null).sort((a, b) => (a.value as number) - (b.value as number)).slice(0, 1)
    .map((i) => `${i.label}: ${round(i.value, 1)}`).join("");

  // Warnings: dimensions in the high bands.
  const warnings: ReportPoint[] = dims.filter((d) => d.score != null && d.score >= 60)
    .sort((a, b) => (b.score as number) - (a.score as number))
    .map((d) => ({ dimension: d.key, text: `${d.label} shows ${bandName(d.score)} indicators (${d.score}/100).`, evidence: strongest(d) }));

  // Protective factors: low dimensions and helpful behaviours actually recorded.
  const protective: ReportPoint[] = dims.filter((d) => d.score != null && d.score < 25 && !NEUTRAL_DIMENSIONS.includes(d.key))
    .map((d) => ({ dimension: d.key, text: `${d.label} is low (${d.score}/100).`, evidence: weakest(d) }));
  const resisted = c.urges.filter((u) => u.resisted || u.redirected_attention).length;
  if (c.urges.length >= 5 && resisted / c.urges.length >= 0.5) protective.push({ text: `You resisted or redirected ${resisted} of ${c.urges.length} logged urges.` });
  const within = c.withIntent.filter((s) => s.duration_minutes <= (s.intended_duration as number)).length;
  if (c.withIntent.length >= 5 && within / c.withIntent.length >= 0.7) protective.push({ text: `${within} of ${c.withIntent.length} sessions with an intention ended within it.` });
  const sleep = c.checkins.map((x) => x.sleep_duration).filter((v): v is number => v != null);
  const minSleep = input.minSleepMinutes ?? 360;
  if (sleep.length >= 5 && (mean(sleep) ?? 0) >= minSleep) protective.push({ text: `Average recorded sleep was ${Math.round((mean(sleep) as number) / 6) / 10} hours over ${sleep.length} nights, meeting your minimum.` });
  if (input.schedule?.adherence != null && input.schedule.baseMinutes >= 600 && input.schedule.adherence >= 75) protective.push({ text: `Schedule adherence was ${input.schedule.adherence}% of recorded planned time.` });
  if (c.checkins.length >= c.days * 0.7) protective.push({ text: `Consistent self-monitoring: ${c.checkins.length} check-ins in ${c.days} days.` });

  // Changes since the previous assessment.
  const prevScores = c.last ? dimensionScoresOf(c.last) : null;
  const changes: AssessmentReport["changes"] = DIMENSIONS.map((d) => {
    const prev = prevScores?.[d.key] ?? null;
    const cur = scores[d.key];
    return { dimension: d.key, label: d.label, previous: prev, current: cur, direction: directionOf(d.key, prev, cur) };
  });

  // Evidence from records.
  const evidence = [
    `${c.sessions.length} sessions (${Math.round(c.sessions.reduce((a, s) => a + s.duration_minutes, 0) / 6) / 10} h) on ${new Set(c.sessions.map((s) => s.session_date)).size} days; ${c.checkins.length} check-ins; ${c.observed} of ${c.days} days with any record.`,
    c.withIntent.length ? `${c.control.exceededIntended} of ${c.withIntent.length} sessions with an intended duration ran over it.` : "No session had an intended duration recorded.",
    c.control.controlScore != null ? `Personal control score: ${c.control.controlScore}/100.` : "No personal control score (no sessions in the window).",
    c.urges.length ? `${c.urges.length} urges logged; ${c.urges.filter((u) => u.resulted_in_consumption).length} led to consumption.` : "No urge events logged.",
    c.fun ? `Functional impact assessment of ${c.fun.assessment_date}: ${c.fun.overall_impact ?? "—"}/100.` : "No recent functional impact assessment.",
  ];

  // Missing information.
  const missing: string[] = [...c.problems];
  if (!c.emo) missing.push("Emotional attachment assessment is missing or out of date.");
  if (!c.idn) missing.push("Identity attachment assessment is missing or out of date.");
  if (!c.dep) missing.push("Dependency assessment is missing or out of date.");
  if (!c.fun) missing.push("Functional impact assessment is missing or out of date.");
  if (c.sessions.length && c.withIntent.length / c.sessions.length < 0.5) missing.push("Most sessions have no intended duration, which limits the loss-of-control measures.");
  const noOutcome = c.sessions.filter((s) => !s.outcome).length;
  if (noOutcome) missing.push(`${noOutcome} session(s) have no post-session questionnaire.`);
  dims.filter((d) => d.score == null).forEach((d) => missing.push(`${d.label}: ${d.missing}`));

  // Next steps — practical, non-judgemental, consistent with the chosen goal mode.
  const nextSteps: string[] = [];
  if (!c.emo || !c.idn || !c.dep || !c.fun) nextSteps.push("Complete the missing questionnaires so every dimension can be estimated.");
  if (c.checkins.length < input.settings.minCheckins) nextSteps.push("Complete the daily check-in on more days; confidence in the estimate depends on it.");
  if (c.sessions.length && c.withIntent.length / c.sessions.length < 0.5) nextSteps.push("Set an intended duration before each session so planned and actual time can be compared.");
  const controlHigh = Math.max(scores.loss_of_control ?? 0, scores.difficulty_stopping ?? 0) >= 60;
  if (controlHigh) {
    if (mode === "controlled_limit" || mode === "reduce_gradually" || mode === "track_only")
      nextSteps.push("Plan sessions in the planner with an intended stop time and a final-stop reminder, and compare planned with actual duration.");
    else nextSteps.push("Use the urge delay timer and plan alternative activities for the times when urges are most frequent.");
  }
  if ((scores.functional_impairment ?? 0) >= 40) nextSteps.push("Protect sleep, study and work blocks in the planner and review the conflict warnings before planning a session.");
  if ((scores.intrusive_thoughts ?? 0) >= 60) nextSteps.push("Log intrusive thoughts when they happen to see when and where they cluster.");
  if (c.level != null && c.level >= 4) nextSteps.push("If you are concerned, consider talking to a qualified professional (a GP, psychologist or sexologist). Only a clinical assessment can establish whether any condition applies.");
  if (!nextSteps.length) nextSteps.push("Keep recording as you are; re-run the estimate in one to two weeks to see how it changes.");

  // Narrative summary in the style of section 15.3.
  const by = (lo: number, hi: number) => dims.filter((d) => d.score != null && d.score >= lo && d.score < hi).map((d) => d.label.toLowerCase());
  const high = by(60, 101);
  const moderate = by(40, 60);
  const parts: string[] = [];
  if (c.overallScore == null) parts.push("There is not yet enough recorded information to estimate your pattern.");
  else {
    parts.push(high.length ? `Your recorded pattern currently shows high indicators of ${listJoin(high)}.` : "No dimension currently shows high indicators.");
    if (moderate.length) parts.push(`Moderate indicators: ${listJoin(moderate)}.`);
    const fi = scores.functional_impairment;
    parts.push(fi == null ? "Functional impact could not be estimated from the information recorded." : `Your functional impact is currently ${bandName(fi)} (${fi}/100) based on the information recorded.`);
    if (c.level != null) parts.push(`Overall estimate: ${LEVELS[c.level - 1].name.toLowerCase()} (${c.overallScore}/100), with ${c.confidence.level} confidence.`);
  }
  parts.push("These findings are self-monitoring estimates and do not establish a medical diagnosis.");

  return { summary: parts.join(" "), warnings, protective, changes, evidence, missing, nextSteps, overallTrend: c.last ? overallTrend(changes) : null };
}

// ---------------------------------------------------------------------------

/** Dimension scores of a saved assessment. v1 rows (8 dimensions) are mapped where the meaning is the same. */
export function dimensionScoresOf(a: SeverityAssessment): Record<DimensionKey, number | null> {
  const out = Object.fromEntries(DIMENSIONS.map((d) => [d.key, null])) as Record<DimensionKey, number | null>;
  if (a.dimension_scores && Object.keys(a.dimension_scores).length) {
    for (const d of DIMENSIONS) out[d.key] = a.dimension_scores[d.key] == null ? null : Number(a.dimension_scores[d.key]);
    return out;
  }
  const legacy: [DimensionKey, keyof SeverityAssessment][] = [
    ["consumption_intensity", "consumption_intensity"], ["loss_of_control", "loss_of_control"], ["sexual_preoccupation", "sexual_preoccupation"],
    ["emotional_attachment", "emotional_attachment"], ["identity_attachment", "identity_attachment"], ["psychological_reliance", "psychological_reliance"],
    ["difficulty_stopping", "disengagement_difficulty"], ["functional_impairment", "functional_impairment"],
  ];
  for (const [k, col] of legacy) out[k] = a[col] == null ? null : Number(a[col]);
  return out;
}

/** Category of a saved assessment (v1 rows only have the level number). */
export function categoryOf(a: Pick<SeverityAssessment, "category" | "overall_monitoring_level">): SeverityCategory | null {
  if (a.category) return a.category;
  return a.overall_monitoring_level ? LEVELS[a.overall_monitoring_level - 1].key : null;
}
