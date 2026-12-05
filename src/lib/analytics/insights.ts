// Section 4.3 — Neutral, data-based observations. Each insight carries the
// numbers it was derived from, so it can always be traced back to records.
// Insights describe associations in the records; they never claim causes.

import { addDays, daysBetween, type ISODate, weekStart } from "../dates";
import type { DailyCheckin, EmotionalAssessment, Session } from "../types";
import { consumptionFrequency, inRange, minutesByDate } from "./consumption";
import { mean, median, round } from "./stats";

export interface Insight {
  id: string;
  text: string;
  evidence: string;
  /** "up" / "down" / "same" describe direction only — not whether it is good or bad. */
  direction: "up" | "down" | "same" | "info";
}

const REL_THRESHOLD = 0.1; // 10% relative change counts as a change
const ABS_THRESHOLD_SCALE = 0.5; // 0.5 points on a 0-10 scale

function describeChange(cur: number, prev: number, scale: boolean): "up" | "down" | "same" {
  const diff = cur - prev;
  if (scale) return Math.abs(diff) < ABS_THRESHOLD_SCALE ? "same" : diff > 0 ? "up" : "down";
  if (prev === 0) return cur === 0 ? "same" : "up";
  return Math.abs(diff) / prev < REL_THRESHOLD ? "same" : diff > 0 ? "up" : "down";
}

const WORD = { up: "increased", down: "decreased", same: "remained roughly unchanged" } as const;

export interface InsightInput {
  sessions: Session[];
  checkins: DailyCheckin[];
  emotional: EmotionalAssessment[];
  /** Current period. The previous period is the same length immediately before it. */
  start: ISODate;
  end: ISODate;
}

export function generateInsights({ sessions, checkins, emotional, start, end }: InsightInput): Insight[] {
  const out: Insight[] = [];
  const len = daysBetween(start, end) + 1;
  const pStart = addDays(start, -len);
  const pEnd = addDays(start, -1);
  const cur = inRange(sessions, (s) => s.session_date, start, end);
  const prev = inRange(sessions, (s) => s.session_date, pStart, pEnd);
  const periodName = len === 7 ? "week" : `${len} days`;

  // 1. Average session duration
  if (cur.length >= 2 && prev.length >= 2) {
    const a = mean(cur.map((s) => s.duration_minutes))!;
    const b = mean(prev.map((s) => s.duration_minutes))!;
    const dir = describeChange(a, b, false);
    out.push({
      id: "avg-duration",
      direction: dir,
      text: `Your average session duration ${WORD[dir]} compared with the previous ${periodName}.`,
      evidence: `${Math.round(a)} min across ${cur.length} sessions vs ${Math.round(b)} min across ${prev.length} sessions.`,
    });
  }

  // 2. Consumption frequency (share of observed days with consumption)
  const fc = consumptionFrequency(sessions, checkins, start, end);
  const fp = consumptionFrequency(sessions, checkins, pStart, pEnd);
  if (fc.observedDays >= 3 && fp.observedDays >= 3) {
    const a = fc.consumptionDays / fc.observedDays;
    const b = fp.consumptionDays / fp.observedDays;
    const dir = Math.abs(a - b) < 0.1 ? "same" : a > b ? "up" : "down";
    out.push({
      id: "frequency",
      direction: dir,
      text: `Your consumption frequency ${WORD[dir]} compared with the previous ${periodName}.`,
      evidence: `${fc.consumptionDays} of ${fc.observedDays} recorded days vs ${fp.consumptionDays} of ${fp.observedDays} recorded days.`,
    });
  }

  // 3. Urge intensity on days after gooning sessions vs other days
  const checkinsInRange = inRange(checkins, (c) => c.checkin_date, addDays(start, -len), end);
  const goonDays = new Set(sessions.filter((s) => s.session_type === "gooning").map((s) => s.session_date));
  const afterGoon: number[] = [];
  const otherDays: number[] = [];
  for (const c of checkinsInRange) {
    if (c.urge_score == null) continue;
    (goonDays.has(addDays(c.checkin_date, -1)) ? afterGoon : otherDays).push(c.urge_score);
  }
  if (afterGoon.length >= 3 && otherDays.length >= 3) {
    const a = mean(afterGoon)!, b = mean(otherDays)!;
    const dir = describeChange(a, b, true);
    out.push({
      id: "urge-after-gooning",
      direction: dir,
      text:
        dir === "same"
          ? "Your urge intensity was similar on days following gooning sessions and on other days."
          : `Your urge intensity was ${dir === "up" ? "higher" : "lower"} on days following gooning sessions than on other days. This is an association in your records, not proof of cause.`,
      evidence: `Average ${round(a, 1)}/10 on ${afterGoon.length} days after gooning vs ${round(b, 1)}/10 on ${otherDays.length} other days (last ${len * 2} days).`,
    });
  }

  // 4. Difficulty stopping
  const dc = mean(cur.map((s) => s.difficulty_stopping));
  const dp = mean(prev.map((s) => s.difficulty_stopping));
  const nDc = cur.filter((s) => s.difficulty_stopping != null).length;
  const nDp = prev.filter((s) => s.difficulty_stopping != null).length;
  if (dc != null && dp != null && nDc >= 2 && nDp >= 2) {
    const dir = describeChange(dc, dp, true);
    out.push({
      id: "difficulty-stopping",
      direction: dir,
      text: `Your reported difficulty stopping ${WORD[dir]} compared with the previous ${periodName}.`,
      evidence: `${round(dc, 1)}/10 (${nDc} sessions) vs ${round(dp, 1)}/10 (${nDp} sessions).`,
    });
  }

  // 5. Emotional attachment stability (all assessments to date)
  const em = [...emotional].sort((a, b) => a.assessment_date.localeCompare(b.assessment_date) || a.created_at.localeCompare(b.created_at));
  if (em.length >= 2) {
    const scores = em.map((e) => Number(e.emotional_attachment_score));
    const first = scores[0], last = scores[scores.length - 1];
    const min = Math.min(...scores), max = Math.max(...scores);
    let text: string;
    let direction: Insight["direction"];
    if (min >= 7) { text = "Your emotional attachment score has remained consistently high."; direction = "same"; }
    else if (max <= 3) { text = "Your emotional attachment score has remained consistently low."; direction = "same"; }
    else { direction = describeChange(last, first, true); text = `Your emotional attachment score has ${WORD[direction]} since your first assessment.`; }
    out.push({ id: "emotional-trend", direction, text, evidence: `${em.length} assessments, from ${round(first, 1)} to ${round(last, 1)} (range ${round(min, 1)}–${round(max, 1)}).` });
  }

  // 6. Sleep in weeks with longer consumption (all data, complete weeks with ≥3 sleep records)
  const byDate = minutesByDate(sessions);
  const weeks = new Map<ISODate, { minutes: number; sleep: number[] }>();
  for (const c of checkins) {
    if (c.sleep_duration == null) continue;
    const w = weekStart(c.checkin_date);
    if (!weeks.has(w)) weeks.set(w, { minutes: 0, sleep: [] });
    weeks.get(w)!.sleep.push(c.sleep_duration);
  }
  for (const [d, m] of byDate) {
    const w = weekStart(d);
    if (weeks.has(w)) weeks.get(w)!.minutes += m;
  }
  const usable = [...weeks.values()].filter((w) => w.sleep.length >= 3);
  if (usable.length >= 4) {
    const med = median(usable.map((w) => w.minutes))!;
    const high = usable.filter((w) => w.minutes > med);
    const low = usable.filter((w) => w.minutes <= med);
    if (high.length >= 2 && low.length >= 2) {
      const sh = mean(high.map((w) => mean(w.sleep)))!;
      const sl = mean(low.map((w) => mean(w.sleep)))!;
      const diff = sh - sl;
      const dir = Math.abs(diff) < 15 ? "same" : diff > 0 ? "up" : "down";
      out.push({
        id: "sleep-vs-consumption",
        direction: dir,
        text:
          dir === "same"
            ? "Your sleep duration was similar in weeks with longer and shorter consumption."
            : `Your sleep duration was ${dir === "down" ? "shorter" : "longer"} during weeks with longer consumption. This is an association, not proof of cause.`,
        evidence: `Average ${round(sh / 60, 1)}h sleep in ${high.length} higher-consumption weeks vs ${round(sl / 60, 1)}h in ${low.length} lower-consumption weeks.`,
      });
    }
  }

  return out;
}
