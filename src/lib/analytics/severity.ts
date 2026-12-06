// Personal monitoring estimate (formula version severity-v3).
//
// Thirteen separate 0-100 dimensions, each with its own classification, its own
// confidence, a plain-language explanation built from the user's records and a
// list of what is missing; four domain scores; an overall estimate with
// progression rules; and a written report.
//
// This is a personal monitoring estimate. It is NOT a validated instrument, NOT
// a screening result and never a diagnosis. Validated screening instruments are
// kept separately (src/lib/instruments.ts) and are only compared with this
// estimate, never mixed into it. Every formula is documented in docs/FORMULAS.md
// and each saved estimate records its formula version, so history is never rewritten.

import { addDays, daysBetween, eachDay, dateOfTimestamp, formatDate, type ISODate } from "../dates";
import type {
  AppSettings, AssessmentReport, ControlAssessment, DailyCheckin, DependencyAssessment, EmotionalAssessment, FunctionalImpact,
  Goal, GoalMode, IdentityAssessment, IntrusiveThought, ReportPoint, Screening, SeverityAssessment, SeverityCategory, Session, UrgeEvent,
} from "../types";
import { computeControl } from "./control";
import { inRange, observedDates } from "./consumption";
import { evaluateGoals } from "./goals";
import { clamp, mean, pct, round } from "./stats";

export const FORMULA_VERSION = "severity-v3";

export const DOMAINS = [
  { key: "use", label: "Use and preoccupation" },
  { key: "control", label: "Control" },
  { key: "attachment", label: "Attachment and reliance" },
  { key: "impact", label: "Daily-life impact" },
] as const;
export type DomainKey = (typeof DOMAINS)[number]["key"];

export const DIMENSIONS = [
  { key: "sexual_preoccupation", label: "Sexual preoccupation", weight: 1.5, domain: "use",
    description: "How much sexual urges and the wish to enter the femdom world occupy your attention." },
  { key: "consumption_intensity", label: "Consumption intensity", weight: 1.5, domain: "use",
    description: "How often and how long you consume, relative to the days you recorded." },
  { key: "compulsive_pattern", label: "Compulsive-pattern indicators", weight: 2, domain: "control",
    description: "Behavioural signs of use beyond intention: over-running plans, repeat sessions, urges acted on, continuing despite a cost." },
  { key: "loss_of_control", label: "Loss of control", weight: 2, domain: "control",
    description: "How hard it is to keep to your own limits and to resist urges." },
  { key: "control_attempts", label: "Unsuccessful attempts to reduce", weight: 1.5, domain: "control",
    description: "Attempts to cut down or stop that did not hold, and personal goals or commitments not met." },
  { key: "emotional_attachment", label: "Emotional attachment", weight: 0.5, domain: "attachment",
    description: "How emotionally connected you feel to femdom content and the fantasy world." },
  { key: "companionship_reliance", label: "Companionship", weight: 0.5, domain: "attachment",
    description: "How much consumption fills a need for company, closeness or comfort." },
  { key: "identity_attachment", label: "Identity attachment", weight: 0.5, domain: "attachment",
    description: "How much femdom is part of how you see yourself." },
  { key: "psychological_reliance", label: "Psychological reliance", weight: 1, domain: "attachment",
    description: "Using consumption to regulate emotions, or as the main source of reward." },
  { key: "perceived_dependency", label: "Perceived dependency", weight: 1, domain: "attachment",
    description: "How much you feel you need it, and how being without it feels." },
  { key: "difficulty_stopping", label: "Difficulty disengaging", weight: 1.5, domain: "control",
    description: "How hard it is to end a session and leave the fantasy world afterwards, including gooning sessions." },
  { key: "intrusive_thoughts", label: "Intrusive thoughts", weight: 1, domain: "use",
    description: "Unwanted thoughts that are hard to redirect and interfere with other activities." },
  { key: "functional_impairment", label: "Functional impairment", weight: 2, domain: "impact",
    description: "Effects on sleep, study, work, social life, development and commitments." },
] as const satisfies readonly { key: string; label: string; weight: number; domain: DomainKey; description: string }[];

export type DimensionKey = (typeof DIMENSIONS)[number]["key"];
export const DIMENSION_LABEL = Object.fromEntries(DIMENSIONS.map((d) => [d.key, d.label])) as Record<DimensionKey, string>;

/** Dimensions that describe attachment rather than control or harm: changes are shown as higher/lower, not better/worse. */
export const NEUTRAL_DIMENSIONS: DimensionKey[] = ["emotional_attachment", "companionship_reliance", "identity_attachment"];
export const IMPROVEMENT_WHEN_LOWER: DimensionKey[] = DIMENSIONS.map((d) => d.key).filter((k) => !NEUTRAL_DIMENSIONS.includes(k));

export const LEVELS = [
  { level: 1, key: "minimal", name: "Minimal indicators", short: "Minimal", description: "Little reported preoccupation, limited consumption and no substantial difficulty controlling behaviour." },
  { level: 2, key: "mild", name: "Mild indicators", short: "Mild", description: "Some regular consumption and attachment, but relatively limited loss of control and functional interference." },
  { level: 3, key: "moderate", name: "Moderate indicators", short: "Moderate", description: "Increasing preoccupation, prolonged sessions, noticeable difficulty maintaining limits or emerging interference with daily life." },
  { level: 4, key: "high", name: "High indicators", short: "High", description: "Repeated unsuccessful attempts to control consumption, significant urges, strong attachment and noticeable functional impairment." },
  { level: 5, key: "very_high", name: "Very high indicators", short: "Very high", description: "Persistent difficulty regulating consumption, substantial preoccupation, strong psychological reliance and serious interference with important life responsibilities." },
] as const satisfies readonly { level: number; key: SeverityCategory; name: string; short: string; description: string }[];

export const CATEGORY_NAME = Object.fromEntries(LEVELS.map((l) => [l.key, l.name])) as Record<SeverityCategory, string>;
export const CATEGORY_SHORT = Object.fromEntries(LEVELS.map((l) => [l.key, l.short])) as Record<SeverityCategory, string>;

/** Lower bound of each category's band on the 0-100 scale. */
export const LEVEL_BANDS = [0, 20, 40, 60, 80];

/** The top two overall categories centre on control and interference with life, so they need both. */
export const LEVEL_GATES = {
  4: { control: 50, functional_impairment: 40 },
  5: { control: 70, functional_impairment: 60 },
} as const;

export function levelForScore(score: number): number {
  let lvl = 1;
  LEVEL_BANDS.forEach((b, i) => { if (score >= b) lvl = i + 1; });
  return lvl;
}

export function categoryForScore(score: number | null | undefined): SeverityCategory | null {
  return score == null ? null : LEVELS[levelForScore(score) - 1].key;
}

export function bandName(score: number | null | undefined): string {
  if (score == null) return "no data";
  return ["minimal", "mild", "moderate", "high", "very high"][levelForScore(score) - 1];
}

export type ConfidenceLevel = "none" | "low" | "moderate" | "high";
export function confidenceLevel(score: number | null): ConfidenceLevel {
  if (score == null || score <= 0) return "none";
  return score >= 70 ? "high" : score >= 40 ? "moderate" : "low";
}

export type InputSource = "sessions" | "checkins" | "urges" | "thoughts" | "questionnaire" | "snapshot" | "goals" | "planner";

export interface DimensionInput {
  label: string;
  /** 0-100, or null when there is no data (never treated as zero). */
  value: number | null;
  /** Plain-language statement of the records behind the value. */
  detail?: string;
  /** Number of observations the value rests on, and the number needed for full confidence. */
  n?: number;
  target?: number;
  source?: InputSource;
  href?: string;
  /** Legacy (v2) annotation. */
  note?: string;
}

export interface DimensionDetail {
  key: DimensionKey;
  label: string;
  weight: number;
  domain?: DomainKey;
  description?: string;
  score: number | null;
  category?: SeverityCategory | null;
  confidence?: { level: ConfidenceLevel; score: number };
  explanation?: string;
  inputs: DimensionInput[];
  /** v3: list of missing inputs; v2: one sentence. */
  missing?: string[] | string;
}

export interface DomainScore { key: DomainKey; label: string; score: number | null; category: SeverityCategory | null; dimensions: number }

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
  /** Validated screening results, only used to compare with the estimate — never as an input to it. */
  screenings?: Screening[];
}

export interface SeverityResult {
  formulaVersion: string;
  windowStart: ISODate;
  windowEnd: ISODate;
  dimensions: DimensionDetail[];
  scores: Record<DimensionKey, number | null>;
  domains: DomainScore[];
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

const num = (v: number | null | undefined) => (v == null ? null : Number(v));
const scaled = (v: number, full: number) => round(clamp((v / full) * 100), 1);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function listJoin(xs: string[]): string {
  if (xs.length <= 1) return xs.join("");
  return `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;
}

/** Average of 0-10 ratings, rescaled to 0-100, with the number of ratings it rests on. */
function rating(label: string, xs: (number | null | undefined)[], what: string, source: InputSource, href: string, target = 14): DimensionInput {
  const vals = xs.filter((x): x is number => x != null).map(Number);
  const m = mean(vals);
  return {
    label, source, href, target, n: vals.length,
    value: m == null ? null : round(m * 10, 1),
    detail: m == null ? undefined : `average ${round(m, 1)}/10 over ${plural(vals.length, what)}`,
  };
}

/** Share (0-100) of a count, with a minimum denominator before it is calculated. */
function shareOf(label: string, part: number, whole: number, what: string, source: InputSource, href: string, minWhole = 1, target = 10): DimensionInput {
  return {
    label, source, href, target, n: whole,
    value: whole >= minWhole ? round(pct(part, whole), 1) : null,
    detail: whole >= minWhole ? `${part} of ${plural(whole, what)}` : whole > 0 ? `only ${plural(whole, what)} — at least ${minWhole} needed` : undefined,
  };
}

/** A questionnaire score on 0-10, rescaled to 0-100. */
function questionnaire(label: string, v: number | null | undefined, date: string | null, href: string): DimensionInput {
  const x = num(v);
  return {
    label, source: "questionnaire", href, n: x == null ? 0 : 1, target: 1,
    value: x == null ? null : round(x * 10, 1),
    detail: x == null ? undefined : `${round(x, 1)}/10 on the questionnaire of ${formatDate(date!, "d MMM")}`,
  };
}

function inputConfidence(i: DimensionInput): number {
  if (i.value == null) return 0;
  if (!i.target) return 1;
  return Math.min(1, (i.n ?? 0) / i.target);
}

function finishDimension(key: DimensionKey, inputs: DimensionInput[], noDataReason?: string): DimensionDetail {
  const d = DIMENSIONS.find((x) => x.key === key)!;
  const withData = inputs.filter((i) => i.value != null);
  const m = mean(withData.map((i) => i.value));
  const score = m == null ? null : round(clamp(m), 1);
  const confScore = inputs.length ? Math.round((inputs.reduce((a, i) => a + inputConfidence(i), 0) / inputs.length) * 100) : 0;
  const missing = inputs.filter((i) => i.value == null).map((i) => (i.detail ? `${i.label} (${i.detail})` : i.label));
  const category = categoryForScore(score);

  let explanation: string;
  if (score == null) {
    explanation = noDataReason ?? `Not estimated: none of the ${inputs.length} measures behind this dimension has data in the window. Missing data is not treated as zero.`;
  } else {
    const sorted = [...withData].sort((a, b) => (b.value as number) - (a.value as number));
    const top = sorted.slice(0, 2).map((i) => `${i.label.toLowerCase()} — ${i.detail ?? round(i.value, 0)}`);
    const low = sorted.length > 2 ? sorted.at(-1)! : null;
    const parts = [`${bandName(score)[0].toUpperCase()}${bandName(score).slice(1)} (${score}/100), based on ${plural(withData.length, "measure")} of ${inputs.length}.`];
    parts.push(`Highest: ${listJoin(top)}.`);
    if (low) parts.push(`Lowest: ${low.label.toLowerCase()} — ${low.detail ?? round(low.value, 0)}.`);
    if (missing.length) parts.push(`Not measured: ${plural(missing.length, "input")}, so the estimate rests on what was recorded.`);
    explanation = parts.join(" ");
  }

  return {
    key, label: d.label, weight: d.weight, domain: d.domain, description: d.description,
    score, category, confidence: { level: score == null ? "none" : confidenceLevel(confScore), score: score == null ? 0 : confScore },
    explanation, inputs, missing,
  };
}

// ---------------------------------------------------------------------------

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
  const outcomes = sessions.map((s) => s.outcome).filter((o): o is NonNullable<typeof o> => !!o);

  const maxAge = cfg.questionnaireMaxAgeDays;
  const emo = latestWithin(input.emotional, today, maxAge);
  const idn = latestWithin(input.identity, today, maxAge);
  const dep = latestWithin(input.dependency, today, maxAge);
  const fun = latestWithin(input.functional, today, maxAge);
  const snapshots = input.controls.filter((c) => c.period_end >= start && c.assessment_date <= end);
  const lastSnapshot = latestWithin(snapshots, today, cfg.assessmentWindowDays);
  const control = computeControl(input.sessions, input.goals, start, end);

  const S = `/sessions?from=${start}&to=${end}`;
  const C = "/checkin";
  const U = "/urges";
  const dims: DimensionDetail[] = [];

  // Sexual preoccupation
  {
    const perDay = observed.size ? urges.length / observed.size : null;
    dims.push(finishDimension("sexual_preoccupation", [
      questionnaire("Preoccupation (dependency questionnaire)", dep?.preoccupation_score, dep?.assessment_date ?? null, "/dependency"),
      rating("Sexual urges (check-ins)", checkins.map((c) => c.urge_score), "check-in", "checkins", C),
      rating("Desire to enter the femdom world (check-ins)", checkins.map((c) => c.urge_enter_world), "check-in", "checkins", C),
      rating("Intensity of logged urges", urges.map((u) => u.intensity), "logged urge", "urges", U, 10),
      { label: "Logged urges per recorded day (3 or more = 100)", source: "urges", href: U, n: observed.size, target: 14,
        // No urges logged at all usually means the urge log is not used, not that there were no urges.
        value: perDay == null || observed.size < 7 || urges.length === 0 ? null : scaled(perDay, 3),
        detail: urges.length === 0 ? "no urges logged — not counted as zero" : `${plural(urges.length, "urge")} over ${plural(observed.size, "recorded day")}` },
    ]));
  }

  // Consumption intensity
  {
    const consumptionDays = new Set(sessions.map((s) => s.session_date));
    checkins.filter((c) => c.consumed).forEach((c) => consumptionDays.add(c.checkin_date));
    const totalMin = sessions.reduce((a, s) => a + s.duration_minutes, 0);
    const avgDaily = observed.size ? totalMin / observed.size : null;
    dims.push(finishDimension("consumption_intensity", [
      shareOf("Days with consumption", consumptionDays.size, observed.size, "recorded day", "sessions", S, 7, 14),
      { label: `Average time per recorded day (${cfg.consumptionCeilingMinutes} min = 100)`, source: "sessions", href: S, n: observed.size, target: 14,
        value: avgDaily == null || observed.size < 7 ? null : scaled(avgDaily, cfg.consumptionCeilingMinutes),
        detail: avgDaily == null ? undefined : `${Math.round(avgDaily)} min per recorded day (${Math.round(totalMin / 6) / 10} h in total)` },
      shareOf("Sessions of 3 hours or longer", sessions.filter((s) => s.duration_minutes >= 180).length, sessions.length, "session", "sessions", S),
    ], "Not estimated: no sessions or check-ins in the window."));
  }

  // Compulsive-pattern indicators (behavioural signs only)
  {
    const perDay = new Map<string, number>();
    sessions.forEach((s) => perDay.set(s.session_date, (perDay.get(s.session_date) ?? 0) + 1));
    const multi = [...perDay.values()].filter((n) => n >= 2).length;
    dims.push(finishDimension("compulsive_pattern", [
      shareOf("Sessions that ran over the intended duration", control.exceededIntended, withIntent.length, "session with an intention", "sessions", S),
      shareOf("Consumption days with two or more sessions", multi, perDay.size, "consumption day", "sessions", S),
      shareOf("Sessions where track of time was lost", sessions.filter((s) => s.lost_track_of_time).length, sessions.length, "session", "sessions", S),
      shareOf("Logged urges that led to consumption", urges.filter((u) => u.resulted_in_consumption).length, urges.length, "logged urge", "urges", U, 3),
      shareOf("Sessions continued despite a cost to sleep, plans, study or work", sessions.filter((s) => s.sacrificed_sleep || s.cancelled_plans || s.postponed_study_work).length, sessions.length, "session", "sessions", S),
    ]));
  }

  // Loss of control
  {
    const selfRated = lastSnapshot ? (lastSnapshot.answers_json as { selfRatedDifficulty?: number | null }).selfRatedDifficulty : null;
    dims.push(finishDimension("loss_of_control", [
      { label: "100 − personal control score", source: "sessions", href: "/control", n: control.sessions, target: 10,
        value: control.controlScore == null ? null : round(100 - control.controlScore, 1),
        detail: control.controlScore == null ? undefined : `control score ${control.controlScore}/100 over ${plural(control.sessions, "session")}` },
      rating("Difficulty resisting urges (check-ins)", checkins.map((c) => c.urge_difficulty_resisting), "check-in", "checkins", C),
      { ...questionnaire("Self-rated difficulty staying in control (snapshot)", selfRated, lastSnapshot?.assessment_date ?? null, "/control"), source: "snapshot" },
    ]));
  }

  // Unsuccessful attempts to reduce
  {
    const attempts = snapshots.reduce((a, c) => a + (c.unsuccessful_control_attempts ?? 0), 0);
    const reductions = snapshots.reduce((a, c) => a + (c.reduction_attempts ?? 0), 0);
    const returned = snapshots.reduce((a, c) => a + (c.returned_after_attempt ?? 0), 0);
    const goalResults = evaluateGoals(input.goals.filter((g) => g.active), input.sessions, input.checkins, start, end).filter((g) => g.evaluated > 0);
    const goalSuccess = mean(goalResults.map((g) => g.successRate));
    dims.push(finishDimension("control_attempts", [
      { label: "Unsuccessful attempts to cut down or stop (4 or more = 100)", source: "snapshot", href: "/control", n: snapshots.length, target: 1,
        value: snapshots.length ? scaled(attempts, 4) : null,
        detail: snapshots.length ? `${plural(attempts, "unsuccessful attempt")} reported in ${plural(snapshots.length, "control snapshot")}` : undefined },
      { ...shareOf("Returned to previous use after a reduction attempt", returned, reductions, "reduction attempt", "snapshot", "/control"), target: 1 },
      { label: "Personal goals not met", source: "goals", href: "/progress/goals", n: goalResults.length, target: 1,
        value: goalSuccess == null ? null : round(100 - goalSuccess, 1),
        detail: goalResults.length ? `${round(goalSuccess, 0)}% average success across ${plural(goalResults.length, "goal")}` : undefined },
      shareOf("Sessions that broke a personal commitment", control.commitmentsBroken, sessions.length, "session", "sessions", S),
    ], "Not estimated: no control snapshots, goals or sessions in the window."));
  }

  // Emotional attachment
  dims.push(finishDimension("emotional_attachment", [
    questionnaire("Emotional attachment score", emo?.emotional_attachment_score, emo?.assessment_date ?? null, "/attachment"),
  ], `Not estimated: no emotional attachment questionnaire in the last ${maxAge} days.`));

  // Companionship
  {
    const withMot = sessions.filter((s) => s.motivations.length > 0);
    const r4 = dep ? num((dep.answers_json as Record<string, number>).r4) : null;
    dims.push(finishDimension("companionship_reliance", [
      questionnaire("Companionship score (attachment questionnaire)", emo?.companionship_score, emo?.assessment_date ?? null, "/attachment"),
      questionnaire("“Fulfils my need for companionship” (dependency questionnaire)", r4, dep?.assessment_date ?? null, "/dependency"),
      shareOf("Sessions motivated by companionship, loneliness or comfort",
        withMot.filter((s) => s.motivations.some((m) => m === "companionship" || m === "loneliness" || m === "emotional_comfort")).length,
        withMot.length, "session with a recorded motivation", "sessions", S, 3),
    ], `Not estimated: no emotional attachment or dependency questionnaire in the last ${maxAge} days and too few sessions with a motivation.`));
  }

  // Identity attachment
  dims.push(finishDimension("identity_attachment", [
    questionnaire("Identity attachment score", idn?.identity_attachment_score, idn?.assessment_date ?? null, "/identity"),
  ], `Not estimated: no identity questionnaire in the last ${maxAge} days.`));

  // Psychological reliance
  dims.push(finishDimension("psychological_reliance", [
    questionnaire("Emotional reliance (dependency questionnaire)", dep?.emotional_reliance_score, dep?.assessment_date ?? null, "/dependency"),
    questionnaire("Reward comparison (dependency questionnaire)", dep?.reward_comparison_score, dep?.assessment_date ?? null, "/dependency"),
    questionnaire("Emotional comfort (attachment questionnaire)", emo?.comfort_score, emo?.assessment_date ?? null, "/attachment"),
    rating("Desire for emotional comfort (check-ins)", checkins.map((c) => c.urge_emotional_comfort), "check-in", "checkins", C),
  ]));

  // Perceived dependency
  dims.push(finishDimension("perceived_dependency", [
    questionnaire("Perceived need (dependency questionnaire)", dep?.perceived_need_score, dep?.assessment_date ?? null, "/dependency"),
    questionnaire("Emotional separation (attachment questionnaire)", emo?.separation_score, emo?.assessment_date ?? null, "/attachment"),
  ], `Not estimated: no dependency or emotional attachment questionnaire in the last ${maxAge} days.`));

  // Difficulty disengaging (gooning measures only when there were gooning sessions — otherwise not applicable, not zero)
  {
    const avgAttempts = sessions.length ? sessions.reduce((a, s) => a + (s.stop_attempts ?? 0), 0) / sessions.length : null;
    const goon = sessions.filter((s) => s.session_type === "gooning");
    const go = goon.map((s) => s.outcome).filter((o): o is NonNullable<typeof o> => !!o);
    const inputs: DimensionInput[] = [
      rating("Difficulty stopping (sessions)", sessions.map((s) => s.difficulty_stopping), "session", "sessions", S, 10),
      rating("Desire to continue after sessions", outcomes.map((o) => o.desire_to_continue), "post-session questionnaire", "sessions", S, 10),
      { label: "Unsuccessful stop attempts per session (3 or more = 100)", source: "sessions", href: S, n: sessions.length, target: 10,
        value: avgAttempts == null ? null : scaled(avgAttempts, 3),
        detail: avgAttempts == null ? undefined : `${round(avgAttempts, 1)} per session over ${plural(sessions.length, "session")}` },
      shareOf("Sessions where stopping was postponed", control.postponedStopping, sessions.length, "session", "sessions", S),
    ];
    if (goon.length) {
      inputs.push(
        rating("Wanting to continue or return after gooning", go.flatMap((o) => [o.desire_to_continue, o.desire_to_return]), "gooning rating", "sessions", S, 6),
        rating("Missing the fantasy world after gooning", go.map((o) => o.missing_fantasy_world), "gooning session", "sessions", S, 3),
      );
    }
    dims.push(finishDimension("difficulty_stopping", inputs, "Not estimated: no sessions in the window."));
  }

  // Intrusive thoughts
  dims.push(finishDimension("intrusive_thoughts", [
    rating("Intrusive-thought intensity (check-ins)", checkins.map((c) => c.intrusive_thought_score), "check-in", "checkins", C),
    rating("Thought frequency (check-ins)", checkins.map((c) => c.thought_frequency), "check-in", "checkins", C),
    rating("Difficulty redirecting attention (check-ins)", checkins.map((c) => c.thought_redirect_difficulty), "check-in", "checkins", C),
    rating("Interference with other activities (check-ins)", checkins.map((c) => c.thought_interference), "check-in", "checkins", C),
    rating("Intensity of logged intrusive thoughts", thoughts.map((t) => t.intensity), "logged thought", "thoughts", U, 5),
  ]));

  // Functional impairment
  {
    const answered = checkins.filter((c) => c.interfered_commitments != null);
    const sch = input.schedule && input.schedule.baseMinutes >= 120 ? input.schedule : null;
    dims.push(finishDimension("functional_impairment", [
      { label: "Overall functional impact (questionnaire)", source: "questionnaire", href: "/impact", n: fun ? 1 : 0, target: 1,
        value: num(fun?.overall_impact) == null ? null : round(Number(fun!.overall_impact), 1),
        detail: fun?.overall_impact == null ? undefined : `${round(Number(fun.overall_impact), 0)}/100 on the questionnaire of ${formatDate(fun.assessment_date, "d MMM")}` },
      shareOf("Sessions that cost sleep or postponed study or work", sessions.filter((s) => s.sacrificed_sleep || s.postponed_study_work).length, sessions.length, "session", "sessions", S),
      shareOf("Check-ins reporting interference with commitments", answered.filter((c) => c.interfered_commitments).length, answered.length, "check-in", "checkins", C, 3, 14),
      { label: "Planned time displaced by consumption", source: "planner", href: "/planner/week", n: sch ? 1 : 0, target: 1,
        value: sch ? round(pct(sch.displacedMinutes, sch.baseMinutes), 1) : null,
        detail: sch ? `${Math.round(sch.displacedMinutes)} of ${Math.round(sch.baseMinutes)} planned minutes` : undefined },
    ]));
  }

  const scores = Object.fromEntries(dims.map((d) => [d.key, d.score])) as Record<DimensionKey, number | null>;
  const withData = dims.filter((d) => d.score != null);
  const wSum = withData.reduce((a, d) => a + d.weight, 0);
  const overallScore = wSum ? round(withData.reduce((a, d) => a + (d.score as number) * d.weight, 0) / wSum, 1) : null;

  const domains: DomainScore[] = DOMAINS.map((dm) => {
    const members = dims.filter((d) => d.domain === dm.key && d.score != null);
    const s = members.length ? round(mean(members.map((d) => d.score)), 1) : null;
    return { key: dm.key, label: dm.label, score: s, category: categoryForScore(s), dimensions: members.length };
  });

  // ---- Data sufficiency & confidence ------------------------------------
  const problems: string[] = [];
  if (checkins.length < cfg.minCheckins) problems.push(`${checkins.length} of the required ${cfg.minCheckins} daily check-ins in the last ${days} days.`);
  if (observed.size < cfg.minObservedDays) problems.push(`${observed.size} of the required ${cfg.minObservedDays} recorded days in the last ${days} days.`);
  if (withData.length < cfg.minDimensions) problems.push(`${withData.length} of the required ${cfg.minDimensions} dimensions have data.`);
  const ok = problems.length === 0;

  const fresh = [emo, idn, dep, fun].filter(Boolean).length;
  const confParts = [
    { label: "Average confidence of the 13 dimensions", value: Math.round(mean(dims.map((d) => d.confidence?.score ?? 0)) ?? 0) },
    { label: "Check-in coverage (75% of days = full)", value: round(clamp(pct(checkins.length, Math.max(1, days * 0.75)) ?? 0), 0)! },
    { label: "Days with any record", value: round(pct(observed.size, days), 0)! },
    { label: "Questionnaires completed recently (of 4)", value: round(pct(fresh, 4), 0)! },
  ];
  const confScore = round(mean(confParts.map((p) => p.value)), 0)!;
  const confidence = { level: (confScore >= 70 ? "high" : confScore >= 40 ? "moderate" : "low") as "low" | "moderate" | "high", score: confScore, parts: confParts };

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

  const report = buildReport({ dims, scores, domains, overallScore, level, confidence, problems, input, sessions, checkins, urges, withIntent, control, last, start, end, days, observed: observed.size, emo, idn, dep, fun });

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
    domains,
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
// Profile statement and comparison with validated screening
// ---------------------------------------------------------------------------

/** One descriptive sentence about the shape of the profile. Descriptive, never a diagnosis. */
export function profileStatement(domains: DomainScore[]): string {
  const s = Object.fromEntries(domains.map((d) => [d.key, d.score])) as Record<DomainKey, number | null>;
  const known = domains.filter((d) => d.score != null);
  if (known.length < 2) return "Too few domains have data to describe the shape of your profile.";
  const hi = (k: DomainKey, t = 60) => (s[k] ?? -1) >= t;
  const lo = (k: DomainKey, t = 40) => s[k] != null && (s[k] as number) < t;
  if (hi("control") && hi("impact", 40)) return "Control difficulties together with effects on daily life are the most prominent feature of the recorded pattern.";
  if (hi("control") && lo("impact")) return "Difficulty keeping to your own limits stands out, while recorded effects on daily life remain limited.";
  if (hi("attachment") && lo("control") && lo("impact")) return "Strong attachment and interest stand out, while control and daily functioning remain largely intact. Attachment on its own is not a sign of a disorder.";
  if (hi("use") && lo("control") && lo("impact")) return "Frequent use and preoccupation stand out, without marked loss of control or effects on daily life. A high level of interest on its own is not a sign of a disorder.";
  if (hi("impact", 40) && lo("control")) return "Effects on daily life are recorded even though control-related indicators are lower — worth looking at what is being displaced and why.";
  const top = [...known].sort((a, b) => (b.score as number) - (a.score as number))[0];
  if ((top.score as number) < 40) return "No domain is above the moderate range in the recorded data.";
  return `${top.label} is the most prominent domain (${top.score}/100); the others are lower.`;
}

export interface ScreeningComparison { instrument: string; date: string; text: string; agreement: "consistent" | "differs" | "not_comparable" }

/**
 * Compares the latest validated screening results with the monitoring estimate.
 * Only a comparison: screening scores are never fed into the estimate.
 */
export function compareWithScreening(scores: Record<DimensionKey, number | null>, screenings: Screening[], today: ISODate): ScreeningComparison[] {
  const out: ScreeningComparison[] = [];
  const controlSignal = Math.max(scores.loss_of_control ?? -1, scores.control_attempts ?? -1, scores.compulsive_pattern ?? -1);
  const fi = scores.functional_impairment;
  for (const key of ["bps", "csbd19", "ppcs18"]) {
    const latest = screenings.find((s) => s.instrument === key && s.total != null && s.positive != null);
    if (!latest) continue;
    const name = key === "bps" ? "BPS" : key === "csbd19" ? "CSBD-19" : "PPCS-18";
    const age = daysBetween(latest.completed_on, today);
    const stale = age > 183;
    const head = `${name} ${latest.total} on ${formatDate(latest.completed_on, "d MMM yyyy")} (${latest.positive ? "at or above" : "below"} the cut-off of ${latest.cutoff}).`;
    if (controlSignal < 0) {
      out.push({ instrument: name, date: latest.completed_on, agreement: "not_comparable", text: `${head} Your records have no control-related data in this window to compare with.` });
      continue;
    }
    const recordsHigh = controlSignal >= 60 || (fi ?? 0) >= 60;
    const recordsLow = controlSignal < 40 && (fi == null || fi < 40);
    let agreement: ScreeningComparison["agreement"] = "consistent";
    let text: string;
    if (latest.positive && recordsHigh) text = `${head} Consistent with your records, which show high control-related or impact indicators.`;
    else if (!latest.positive && recordsLow) text = `${head} Consistent with your records, which show low control-related and impact indicators.`;
    else if (latest.positive && recordsLow) {
      agreement = "differs";
      text = `${head} Your recent records show lower control-related indicators than the screen suggests. The screen covers the past six months and this estimate only your recent window; incomplete records can also lower the estimate.`;
    } else if (!latest.positive && recordsHigh) {
      agreement = "differs";
      text = `${head} Your records show high control-related or impact indicators although the screen is below its cut-off.${key === "bps" ? " The BPS misses about four in ten people in treatment at this cut-off, so a negative screen does not rule problems out." : ""}`;
    } else text = `${head} Your records are in the middle range, so they neither clearly confirm nor contradict the screen.`;
    if (stale) text += ` It was completed ${Math.round(age / 30)} months ago — consider repeating it.`;
    out.push({ instrument: name, date: latest.completed_on, agreement, text });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Written report
// ---------------------------------------------------------------------------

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
  domains: DomainScore[];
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
  const evidenceOf = (d: DimensionDetail, n = 2) => d.inputs.filter((i) => i.value != null).sort((a, b) => (b.value as number) - (a.value as number)).slice(0, n)
    .map((i) => `${i.label}: ${i.detail ?? round(i.value, 0)}`).join("; ");
  const lowestOf = (d: DimensionDetail) => d.inputs.filter((i) => i.value != null).sort((a, b) => (a.value as number) - (b.value as number)).slice(0, 1)
    .map((i) => `${i.label}: ${i.detail ?? round(i.value, 0)}`).join("");

  // Warnings: dimensions in the high bands.
  const warnings: ReportPoint[] = dims.filter((d) => d.score != null && d.score >= 60)
    .sort((a, b) => (b.score as number) - (a.score as number))
    .map((d) => ({ dimension: d.key, text: `${d.label}: ${bandName(d.score)} indicators (${d.score}/100, ${d.confidence?.level ?? "—"} confidence).`, evidence: evidenceOf(d) }));

  // Protective factors: low dimensions and helpful behaviours actually recorded.
  const protective: ReportPoint[] = dims.filter((d) => d.score != null && d.score < 25 && !NEUTRAL_DIMENSIONS.includes(d.key))
    .map((d) => ({ dimension: d.key, text: `${d.label} is in the ${bandName(d.score)} range (${d.score}/100).`, evidence: lowestOf(d) }));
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
    c.fun ? `Functional impact questionnaire of ${formatDate(c.fun.assessment_date, "d MMM")}: ${c.fun.overall_impact ?? "—"}/100.` : "No recent functional impact questionnaire.",
  ];

  // Missing information.
  const missing: string[] = [...c.problems];
  if (!c.emo) missing.push("Emotional attachment questionnaire is missing or out of date.");
  if (!c.idn) missing.push("Identity questionnaire is missing or out of date.");
  if (!c.dep) missing.push("Dependency questionnaire is missing or out of date.");
  if (!c.fun) missing.push("Functional impact questionnaire is missing or out of date.");
  if (c.sessions.length && c.withIntent.length / c.sessions.length < 0.5) missing.push("Most sessions have no intended duration, which limits the loss-of-control measures.");
  const noOutcome = c.sessions.filter((s) => !s.outcome).length;
  if (noOutcome) missing.push(`${noOutcome} session(s) have no post-session questionnaire.`);
  dims.filter((d) => d.score == null).forEach((d) => missing.push(`${d.label}: ${d.explanation}`));
  dims.filter((d) => d.score != null && d.confidence?.level === "low").forEach((d) => missing.push(`${d.label} has low confidence (${d.confidence?.score}%) — few observations behind it.`));

  // Next steps — practical, non-judgemental, consistent with the chosen goal mode.
  const nextSteps: string[] = [];
  if (!c.emo || !c.idn || !c.dep || !c.fun) nextSteps.push("Complete the missing questionnaires so every dimension can be estimated.");
  if (c.checkins.length < input.settings.minCheckins) nextSteps.push("Complete the daily check-in on more days; confidence in the estimate depends on it.");
  if (c.sessions.length && c.withIntent.length / c.sessions.length < 0.5) nextSteps.push("Set an intended duration before each session so planned and actual time can be compared.");
  const screened = (input.screenings ?? []).filter((s) => s.kind !== "professional" && daysBetween(s.completed_on, input.today) <= 183);
  if (!screened.length) nextSteps.push("Complete a validated screening questionnaire (BPS, 1 minute; CSBD-19, 4 minutes) to compare this estimate with a recognised instrument.");
  const controlHigh = Math.max(scores.loss_of_control ?? 0, scores.difficulty_stopping ?? 0) >= 60;
  if (controlHigh) {
    if (mode === "controlled_limit" || mode === "reduce_gradually" || mode === "track_only")
      nextSteps.push("Plan sessions in the planner with an intended stop time and a final-stop reminder, and compare planned with actual duration.");
    else nextSteps.push("Use the urge delay timer and plan alternative activities for the times when urges are most frequent.");
  }
  if ((scores.functional_impairment ?? 0) >= 40) nextSteps.push("Protect sleep, study and work blocks in the planner and review the conflict warnings before planning a session.");
  if ((scores.intrusive_thoughts ?? 0) >= 60) nextSteps.push("Log intrusive thoughts when they happen to see when and where they cluster.");
  if (c.level != null && c.level >= 4) nextSteps.push("Consider talking to a qualified professional (a GP, psychologist or sexologist). Only a clinical assessment can establish whether any condition applies.");
  if (!nextSteps.length) nextSteps.push("Keep recording as you are; save a new estimate in one to two weeks to see how it changes.");

  // Narrative summary.
  const by = (lo: number, hi: number) => dims.filter((d) => d.score != null && d.score >= lo && d.score < hi).map((d) => d.label.toLowerCase());
  const high = by(60, 101);
  const moderate = by(40, 60);
  const parts: string[] = [];
  if (c.overallScore == null) parts.push("There is not yet enough recorded information to estimate your pattern.");
  else {
    parts.push(high.length ? `Your recorded pattern currently shows high indicators of ${listJoin(high)}.` : "No dimension currently shows high indicators.");
    if (moderate.length) parts.push(`Moderate indicators: ${listJoin(moderate)}.`);
    const fi = scores.functional_impairment;
    parts.push(fi == null ? "Functional impact could not be estimated from the information recorded." : `Functional impact is ${bandName(fi)} (${fi}/100) based on the information recorded.`);
    if (c.level != null) parts.push(`Overall monitoring estimate: ${LEVELS[c.level - 1].name.toLowerCase()} (${c.overallScore}/100), with ${c.confidence.level} confidence.`);
  }
  parts.push("These findings are personal monitoring estimates and do not establish a medical diagnosis.");

  const screening = compareWithScreening(scores, input.screenings ?? [], input.today).map((x) => x.text);

  return {
    summary: parts.join(" "), warnings, protective, changes, evidence, missing, nextSteps,
    overallTrend: c.last ? overallTrend(changes) : null,
    profile: { statement: profileStatement(c.domains), domains: c.domains.map((d) => ({ key: d.key, label: d.label, score: d.score, category: d.category })) },
    screening,
  };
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

/** Saved per-dimension details (v2 and v3 rows store them in answers_json). */
export function savedDimensions(a: SeverityAssessment): DimensionDetail[] {
  const d = (a.answers_json as { dimensions?: DimensionDetail[] })?.dimensions;
  return Array.isArray(d) ? d : [];
}

/** Category of a saved assessment (v1 rows only have the level number). */
export function categoryOf(a: Pick<SeverityAssessment, "category" | "overall_monitoring_level">): SeverityCategory | null {
  if (a.category) return a.category;
  return a.overall_monitoring_level ? LEVELS[a.overall_monitoring_level - 1].key : null;
}
