// Sample data for the local demo backend (development only). Deterministic, so
// screenshots and interaction tests are reproducible. Fictional values only.

import { addDays, todayIn } from "../dates";
import { DEPENDENCY, EMOTIONAL, FUNCTIONAL, IDENTITY } from "../questionnaires";
import { scoreDependency, scoreEmotional, scoreFunctional, scoreIdentity } from "../analytics/questionnaire-scoring";
import { fromWall } from "../planner/recurrence";
import type { Questionnaire } from "../questionnaires";

export const DEMO_USER_ID = "00000000-0000-4000-8000-00000000d3e0";
export const DEMO_TZ = "Europe/Amsterdam";

type Row = Record<string, unknown>;

function prng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildSeed(): Record<string, Row[]> {
  const rnd = prng(20261207);
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
  const chance = (p: number) => rnd() < p;
  const id = () => crypto.randomUUID();
  const today = todayIn(DEMO_TZ);
  const now = new Date().toISOString();
  const base = { user_id: DEMO_USER_ID, created_at: now, updated_at: now };
  const pad = (n: number) => String(n).padStart(2, "0");
  const hm = (m: number) => `${pad(Math.floor(((m % 1440) + 1440) % 1440 / 60))}:${pad(((m % 60) + 60) % 60)}:00`;

  const db: Record<string, Row[]> = {
    st_profiles: [{ id: DEMO_USER_ID, timezone: DEMO_TZ, preferred_theme: "system", settings_json: {}, onboarded_at: addDays(today, -70) + "T09:00:00Z", created_at: now, updated_at: now }],
    st_sessions: [], st_session_outcomes: [], st_daily_checkins: [], st_urge_events: [], st_intrusive_thoughts: [],
    st_emotional_assessments: [], st_identity_assessments: [], st_dependency_assessments: [], st_functional_impact: [],
    st_control_assessments: [], st_severity_assessments: [], st_goals: [], st_reminders: [], st_baseline_items: [],
    st_screenings: [], st_templates: [], st_ai_analyses: [],
  };

  const MOTIVES = ["sexual_desire", "boredom", "stress_relief", "loneliness", "fantasy_world", "habit", "emotional_comfort", "companionship"];
  const TRIGGERS = ["loneliness", "boredom", "stress", "being_alone", "at_computer", "late_night", "after_studying", "memories_fantasies"];

  for (let i = 59; i >= 0; i--) {
    const date = addDays(today, -i);
    const weekend = [0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());
    const n = chance(weekend ? 0.75 : 0.5) ? (chance(0.25) ? 2 : 1) : 0;
    let minutes = 0;
    for (let k = 0; k < n; k++) {
      const type = pick(["orgasm", "orgasm", "gooning", "other"] as const);
      const start = k === 0 ? int(20 * 60, 24 * 60 + 60) : int(14 * 60, 18 * 60);
      const dur = type === "gooning" ? int(60, 240) : int(15, 90);
      const intended = chance(0.6) ? Math.max(15, dur - int(-30, 60)) : null;
      minutes += dur;
      const sid = id();
      db.st_sessions.push({
        ...base, id: sid, session_date: date, start_time: hm(start), end_time: hm(start + dur), duration_minutes: dur,
        session_type: type, masturbation: true, orgasm: type === "orgasm", orgasm_count: type === "orgasm" ? 1 : null,
        urge_before: int(4, 9), arousal_before: int(3, 9), intended_duration: intended, difficulty_stopping: int(2, 9),
        lost_track_of_time: chance(0.3), motivations: [pick(MOTIVES), ...(chance(0.4) ? [pick(MOTIVES)] : [])].filter((v, j, a) => a.indexOf(v) === j),
        motivation_other: null, planned: chance(0.4), stop_attempts: int(0, 3), postponed_stopping: chance(0.3), cancelled_plans: chance(0.1),
        sacrificed_sleep: start + dur > 24 * 60 + 30 && chance(0.6), postponed_study_work: chance(0.2), broke_commitment: chance(0.15),
        max_duration: null, limit_reflection: null, notes: chance(0.2) ? pick(["Late evening after a long study day.", "Started planned, ran over.", "Felt calm afterwards.", "Hard to stop at the intended time."]) : null,
      });
      if (chance(0.65)) {
        db.st_session_outcomes.push({
          ...base, id: id(), session_id: sid, satisfaction: int(3, 9), sexual_fulfilment: int(3, 9), emotional_comfort: int(3, 9), emptiness: int(1, 7),
          loneliness: int(1, 7), guilt: int(0, 6), desire_to_return: int(3, 9), desire_to_continue: int(3, 9), relaxation: type === "orgasm" ? int(4, 9) : null,
          sexual_incompleteness: type === "gooning" ? int(3, 9) : null, missing_fantasy_world: type === "gooning" ? int(3, 9) : null, want_more_stimulation: type === "gooning" ? int(3, 9) : null,
        });
      }
    }
    if (chance(0.82)) {
      const bed = int(22 * 60 + 30, 25 * 60 + 30);
      const sleep = int(330, 500);
      db.st_daily_checkins.push({
        ...base, id: id(), checkin_date: date, consumed: n > 0, session_count: n, total_consumption_minutes: Math.min(minutes, 1440),
        masturbated: n > 0, orgasmed: n > 0 && chance(0.7), gooned: n > 0 && chance(0.3),
        urge_score: int(2, 9), urge_enter_world: int(1, 9), urge_difficulty_resisting: int(1, 8), urge_emotional_comfort: int(1, 8), urge_prolonged_immersion: int(1, 8),
        thought_frequency: int(1, 8), intrusive_thought_score: int(1, 8), thought_redirect_difficulty: int(1, 8), thought_next_session_minutes: null, thoughts_interrupted: chance(0.3),
        thought_duration_minutes: int(5, 90), thought_interference: int(0, 7), concentration: int(3, 9), fatigue: int(2, 8), consumption_distress: int(0, 6), household_minutes: int(0, 60),
        happiness: int(3, 8), sadness: int(1, 6), loneliness: int(1, 8), boredom: int(1, 8), stress: int(2, 8), anxiety: int(1, 7), emotional_emptiness: int(0, 6), satisfaction: int(3, 8), motivation: int(3, 9),
        bedtime: hm(bed), wake_time: hm(bed + sleep), sleep_duration: sleep, sleep_quality: int(3, 9), consumption_delayed_bedtime: n > 0 && chance(0.4), thoughts_affected_sleep: chance(0.2),
        study_hours: weekend ? int(0, 3) : int(2, 7), work_hours: weekend ? int(0, 6) : int(0, 3), exercise_minutes: chance(0.5) ? int(30, 90) : 0, social_interaction_minutes: int(0, 180),
        household_done: chance(0.6), important_tasks_completed: int(0, 5), tasks_postponed: int(0, 3), interfered_commitments: n > 0 && chance(0.25), functional_notes: null,
      });
    }
    if (chance(0.55)) {
      for (let u = 0; u < int(1, 2); u++) {
        const at = fromWall(`${date}T${hm(int(10 * 60, 23 * 60)).slice(0, 5)}`, DEMO_TZ);
        const consumed = chance(0.4);
        db.st_urge_events.push({
          ...base, id: id(), occurred_at: at, intensity: int(3, 9), duration_minutes: int(5, 60), trigger_categories: [pick(TRIGGERS), ...(chance(0.3) ? [pick(TRIGGERS)] : [])].filter((v, j, a) => a.indexOf(v) === j),
          trigger_other: null, emotional_state: pick([null, "restless", "lonely", "tired", "bored"]), resulted_in_consumption: consumed, resisted: !consumed && chance(0.7), redirected_attention: !consumed && chance(0.5), notes: null,
        });
      }
    }
    if (chance(0.3)) {
      db.st_intrusive_thoughts.push({
        ...base, id: id(), occurred_at: fromWall(`${date}T${hm(int(9 * 60, 22 * 60)).slice(0, 5)}`, DEMO_TZ), intensity: int(2, 8), frequency: int(1, 6), duration_minutes: int(2, 30),
        context: pick(["during a lecture", "while studying", "on the train", "at work", "before sleep"]), concentration_interference: int(1, 8), redirection_difficulty: int(1, 8), led_to_urge: chance(0.3), notes: null,
      });
    }
  }

  const answers = (q: Questionnaire, lo: number, hi: number) => Object.fromEntries(q.groups.flatMap((g) => g.items.map((it) => [it.id, int(lo, hi)])));
  for (const [ago, lo, hi] of [[40, 4, 8], [10, 3, 8]] as const) {
    const date = addDays(today, -ago);
    const e = answers(EMOTIONAL, lo, hi), idn = answers(IDENTITY, lo, hi), dep = answers(DEPENDENCY, lo - 1, hi - 1), fun = answers(FUNCTIONAL, 1, 6);
    db.st_emotional_assessments.push({ ...base, id: id(), assessment_date: date, ...scoreEmotional(e), answers_json: e });
    db.st_identity_assessments.push({ ...base, id: id(), assessment_date: date, ...scoreIdentity(idn), answers_json: idn });
    db.st_dependency_assessments.push({ ...base, id: id(), assessment_date: date, ...scoreDependency(dep), answers_json: dep });
    const na = ["work"];
    const fs = scoreFunctional(fun, na);
    const { notApplicable, ...scores } = fs;
    db.st_functional_impact.push({ ...base, id: id(), assessment_date: date, ...scores, answers_json: { answers: fun, notApplicable, version: "functional-v2" }, notes: null, formula_version: "functional-v2" });
  }

  db.st_control_assessments.push({
    ...base, id: id(), assessment_date: addDays(today, -6), period_start: addDays(today, -33), period_end: addDays(today, -6), intended_duration_adherence: 55, difficulty_stopping: 6.1,
    unsuccessful_control_attempts: 2, commitments_broken: 3, reduction_attempts: 2, returned_after_attempt: 1, formula_version: "control-v1", control_score: 52,
    answers_json: { selfRatedDifficulty: 6, notes: null },
  });

  db.st_goals.push(
    { ...base, id: id(), goal_type: "max_session_minutes", target_value: 60, config: {}, label: null, start_date: addDays(today, -30), end_date: null, active: true },
    { ...base, id: id(), goal_type: "sleep_protection", target_value: null, config: { time: "00:30" }, label: null, start_date: addDays(today, -30), end_date: null, active: true },
  );

  db.st_screenings.push({
    ...base, id: id(), kind: "validated", instrument: "bps", instrument_version: "BPS-5 (2020)", completed_on: addDays(today, -20),
    answers: { bps1: 1, bps2: 1, bps3: 1, bps4: 2, bps5: 0 }, total: 5, subscales: {}, cutoff: 4, positive: true,
    interpretation: "BPS total 5 (possible 0–10; cut-off 4). Positive screen — possible problematic pornography use. This is a screening result, not a diagnosis.",
    professional_role: null, outcome: null, diagnosis: null, notes: "",
  });

  return db;
}
