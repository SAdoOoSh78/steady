// Section 12 — Personal control score. Every component is shown separately.
// Recording a session is never penalised by itself, and days without sessions are
// never rewarded: with no sessions in the period, no score is calculated.

import type { ISODate } from "../dates";
import type { Goal, Session } from "../types";
import { activeDailyLimit } from "./goals";
import { minutesByDate } from "./consumption";
import { mean, pct, round } from "./stats";

export interface ControlComponents {
  sessions: number;
  /** A. % of sessions with an intended duration that ended within it. */
  withinIntendedPct: number | null;
  sessionsWithIntention: number;
  /** C. Sessions that ran over the intended duration. */
  exceededIntended: number;
  /** B. % of consumption days that respected the active daily limit goal. */
  dailyLimitPct: number | null;
  daysWithLimit: number;
  /** D. Sessions where a personal commitment was broken. */
  commitmentsBroken: number;
  commitmentBrokenPct: number | null;
  /** E. % of sessions (with the question answered) that were not planned. */
  unintendedPct: number | null;
  sessionsWithPlanAnswer: number;
  avgDifficultyStopping: number | null;
  totalStopAttempts: number;
  postponedStopping: number;
  cancelledPlans: number;
  sacrificedSleep: number;
  postponedStudyWork: number;
  /** Mean of A, B, (100 − D%), (100 − E). Null when there is nothing to score. */
  controlScore: number | null;
  scoreParts: { label: string; value: number }[];
}

export function computeControl(sessions: Session[], goals: Goal[], start: ISODate, end: ISODate): ControlComponents {
  const ss = sessions.filter((s) => s.session_date >= start && s.session_date <= end);
  const withIntent = ss.filter((s) => s.intended_duration != null);
  const within = withIntent.filter((s) => s.duration_minutes <= (s.intended_duration as number));
  const byDate = minutesByDate(ss);
  let daysWithLimit = 0, daysOk = 0;
  for (const [d, m] of byDate) {
    const lim = activeDailyLimit(goals, d);
    if (lim == null) continue;
    daysWithLimit++;
    if (m <= lim) daysOk++;
  }
  const withPlan = ss.filter((s) => s.planned != null);
  const unplanned = withPlan.filter((s) => s.planned === false).length;
  const broken = ss.filter((s) => s.broke_commitment).length;

  const A = pct(within.length, withIntent.length);
  const B = pct(daysOk, daysWithLimit);
  const Dpct = pct(broken, ss.length);
  const E = pct(unplanned, withPlan.length);

  const scoreParts: { label: string; value: number }[] = [];
  if (A != null) scoreParts.push({ label: "Sessions within intended duration", value: A });
  if (B != null) scoreParts.push({ label: "Days within daily limit", value: B });
  if (Dpct != null) scoreParts.push({ label: "Sessions without a broken commitment", value: 100 - Dpct });
  if (E != null) scoreParts.push({ label: "Sessions that were planned", value: 100 - E });

  return {
    sessions: ss.length,
    withinIntendedPct: round(A, 1),
    sessionsWithIntention: withIntent.length,
    exceededIntended: withIntent.length - within.length,
    dailyLimitPct: round(B, 1),
    daysWithLimit,
    commitmentsBroken: broken,
    commitmentBrokenPct: round(Dpct, 1),
    unintendedPct: round(E, 1),
    sessionsWithPlanAnswer: withPlan.length,
    avgDifficultyStopping: round(mean(ss.map((s) => s.difficulty_stopping)), 1),
    totalStopAttempts: ss.reduce((a, s) => a + (s.stop_attempts ?? 0), 0),
    postponedStopping: ss.filter((s) => s.postponed_stopping).length,
    cancelledPlans: ss.filter((s) => s.cancelled_plans).length,
    sacrificedSleep: ss.filter((s) => s.sacrificed_sleep).length,
    postponedStudyWork: ss.filter((s) => s.postponed_study_work).length,
    controlScore: ss.length ? round(mean(scoreParts.map((p) => p.value)), 1) : null,
    scoreParts: scoreParts.map((p) => ({ ...p, value: round(p.value, 1)! })),
  };
}
