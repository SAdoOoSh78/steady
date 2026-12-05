// Section 6.3 — Orgasm vs gooning comparison. Differences are only called
// "notable" when both groups have enough data (see compareGroups).

import { addDays } from "../dates";
import type { DailyCheckin, Session, SessionOutcome } from "../types";
import { compareGroups, type GroupComparison, present } from "./stats";

export interface ComparisonRow {
  key: string;
  label: string;
  unit: string;
  result: GroupComparison;
}

type Getter = (s: Session, next: DailyCheckin | undefined) => number | null | undefined;

const METRICS: { key: string; label: string; unit: string; get: Getter }[] = [
  { key: "duration", label: "Duration", unit: "min", get: (s) => s.duration_minutes },
  { key: "urge_before", label: "Urge before", unit: "/10", get: (s) => s.urge_before },
  { key: "difficulty_stopping", label: "Difficulty stopping", unit: "/10", get: (s) => s.difficulty_stopping },
  { key: "emptiness", label: "Post-session emptiness", unit: "/10", get: (s) => s.outcome?.emptiness },
  { key: "desire_to_return", label: "Immediate desire to return", unit: "/10", get: (s) => s.outcome?.desire_to_return },
  { key: "emotional_comfort", label: "Emotional comfort", unit: "/10", get: (s) => s.outcome?.emotional_comfort },
  { key: "guilt", label: "Guilt or frustration", unit: "/10", get: (s) => s.outcome?.guilt },
  { key: "satisfaction", label: "Satisfaction", unit: "/10", get: (s) => s.outcome?.satisfaction },
  { key: "loneliness", label: "Loneliness after", unit: "/10", get: (s) => s.outcome?.loneliness },
  { key: "next_sleep_hours", label: "Sleep the following night", unit: "h", get: (_s, n) => (n?.sleep_duration != null ? n.sleep_duration / 60 : null) },
  { key: "next_sleep_quality", label: "Sleep quality the following night", unit: "/10", get: (_s, n) => n?.sleep_quality },
];

/**
 * Sleep "following" a session on date D is the sleep recorded in the check-in for D+1
 * (a check-in records the night before it). Only days with a single session type are used
 * for the sleep metrics, so mixed days don't count for both.
 */
export function compareSessionTypes(sessions: Session[], checkins: DailyCheckin[], minN?: number): ComparisonRow[] {
  const byDate = new Map(checkins.map((c) => [c.checkin_date, c]));
  const typesByDate = new Map<string, Set<string>>();
  for (const s of sessions) {
    if (!typesByDate.has(s.session_date)) typesByDate.set(s.session_date, new Set());
    typesByDate.get(s.session_date)!.add(s.session_type);
  }
  const orgasm = sessions.filter((s) => s.session_type === "orgasm");
  const gooning = sessions.filter((s) => s.session_type === "gooning");

  return METRICS.map((m) => {
    const isSleep = m.key.startsWith("next_sleep");
    const collect = (group: Session[]) => {
      if (!isSleep) return present(group.map((s) => m.get(s, undefined))).map(Number);
      const seen = new Set<string>();
      const out: number[] = [];
      for (const s of group) {
        if (seen.has(s.session_date) || typesByDate.get(s.session_date)!.size > 1) continue;
        seen.add(s.session_date);
        const v = m.get(s, byDate.get(addDays(s.session_date, 1)));
        if (v != null) out.push(Number(v));
      }
      return out;
    };
    return { key: m.key, label: m.label, unit: m.unit, result: compareGroups(collect(orgasm), collect(gooning), minN) };
  });
}

export const OUTCOME_FIELDS: (keyof SessionOutcome)[] = [
  "satisfaction", "sexual_fulfilment", "emotional_comfort", "emptiness", "loneliness", "guilt", "desire_to_return", "desire_to_continue",
];
