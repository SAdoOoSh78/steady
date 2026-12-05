import { describe, expect, it } from "vitest";
import { addDays, eachDay, localDateTimeToUtc, minutesBetweenTimes, rangeBounds, utcToLocalDateTime, weekStart } from "../dates";
import { DEFAULT_SETTINGS, type DailyCheckin, type Goal, type Session } from "../types";
import { compareGroups, mean, tTestPValue } from "./stats";
import { scoreDependency, scoreEmotional, scoreFunctional, scoreIdentity, impactCategory } from "./questionnaire-scoring";
import { computeControl } from "./control";
import { evaluateGoal, sessionViolatesSleepTime } from "./goals";
import { computeSeverity, levelForScore } from "./severity";
import { dashboardStats, consumptionFrequency, averageSeries } from "./consumption";
import { generateInsights } from "./insights";
import { buildReport, periodBounds } from "./report";
import { DEPENDENCY, EMOTIONAL, FUNCTIONAL, IDENTITY } from "../questionnaires";

function session(p: Partial<Session> & { session_date: string; duration_minutes: number }): Session {
  return {
    id: Math.random().toString(36), user_id: "u", start_time: "20:00:00", end_time: "21:00:00",
    session_type: "orgasm", masturbation: true, orgasm: true, orgasm_count: 1, urge_before: null, arousal_before: null,
    intended_duration: null, difficulty_stopping: null, lost_track_of_time: false, motivations: [], motivation_other: null,
    planned: null, stop_attempts: 0, postponed_stopping: false, cancelled_plans: false, sacrificed_sleep: false,
    postponed_study_work: false, broke_commitment: false, notes: null, created_at: "", updated_at: "", outcome: null, ...p,
  };
}

function checkin(p: Partial<DailyCheckin> & { checkin_date: string }): DailyCheckin {
  const base: Record<string, unknown> = { id: Math.random().toString(36), user_id: "u", consumed: false, session_count: 0, total_consumption_minutes: 0, masturbated: false, orgasmed: false, gooned: false, created_at: "", updated_at: "" };
  return { ...(base as unknown as DailyCheckin), urge_score: null, intrusive_thought_score: null, thought_frequency: null, sleep_duration: null, ...p } as DailyCheckin;
}

function fill(q: typeof EMOTIONAL, v: number) {
  return Object.fromEntries(q.groups.flatMap((g) => g.items.map((i) => [i.id, v])));
}

describe("dates", () => {
  it("handles sessions across midnight", () => {
    expect(minutesBetweenTimes("23:00", "02:30")).toBe(210);
    expect(minutesBetweenTimes("20:00", "22:15")).toBe(135);
  });
  it("finds Monday week starts", () => {
    expect(weekStart("2026-12-05")).toBe("2026-11-30"); // Saturday -> Monday
    expect(weekStart("2026-11-30")).toBe("2026-11-30");
  });
  it("round-trips local date-times through a timezone", () => {
    const utc = localDateTimeToUtc("2026-07-01T22:30", "Europe/Amsterdam");
    expect(utc).toBe("2026-07-01T20:30:00.000Z");
    expect(utcToLocalDateTime(utc, "Europe/Amsterdam")).toBe("2026-07-01T22:30");
  });
  it("builds ranges ending today", () => {
    expect(rangeBounds("7d", "2026-12-05")).toEqual({ start: "2026-11-29", end: "2026-12-05" });
  });
});

describe("stats", () => {
  it("ignores missing values in means", () => {
    expect(mean([2, null, 4, undefined])).toBe(3);
    expect(mean([null])).toBeNull();
  });
  it("computes a sensible t-test p-value", () => {
    expect(tTestPValue(0, 10)).toBeCloseTo(1, 5);
    expect(tTestPValue(2.228, 10)).toBeCloseTo(0.05, 2); // two-sided critical value
  });
  it("refuses to call differences meaningful with small groups", () => {
    const r = compareGroups([1, 2, 3], [8, 9, 10]);
    expect(r.meaningful).toBe(false);
    expect(r.note).toMatch(/Not enough data/);
  });
  it("flags clear differences with enough data", () => {
    const r = compareGroups([1, 2, 1, 2, 1, 2], [8, 9, 8, 9, 8, 9]);
    expect(r.meaningful).toBe(true);
  });
});

describe("questionnaire scoring", () => {
  it("scores emotional attachment by group and overall", () => {
    const a = fill(EMOTIONAL, 5);
    a.c1 = 10;
    const s = scoreEmotional(a);
    expect(s.companionship_score).toBe(6);
    expect(s.comfort_score).toBe(5);
    expect(s.emotional_attachment_score).toBeCloseTo(5.33, 2);
  });
  it("rejects incomplete questionnaires", () => {
    const a = fill(EMOTIONAL, 5);
    delete a.s5;
    expect(() => scoreEmotional(a)).toThrow();
  });
  it("keeps the identity distinction items out of the score", () => {
    const a = fill(IDENTITY, 2);
    a.d1 = 10; a.d2 = 10; a.d3 = 10;
    expect(scoreIdentity(a).identity_attachment_score).toBe(2);
  });
  it("reports dependency dimensions separately", () => {
    const a = fill(DEPENDENCY, 0);
    a.n1 = 8; a.n2 = 8; a.n3 = 8; a.n4 = 8;
    const s = scoreDependency(a);
    expect(s.perceived_need_score).toBe(8);
    expect(s.preoccupation_score).toBe(0);
  });
  it("excludes not-applicable functional domains", () => {
    const a = fill(FUNCTIONAL, 4);
    const s = scoreFunctional(a, ["work"]);
    expect(s.work_impact).toBeNull();
    expect(s.overall_impact).toBe(40);
    expect(impactCategory(40)).toBe("moderate");
    expect(impactCategory(0)).toBe("none");
  });
});

describe("control score", () => {
  it("does not score a period without sessions (abstinence is not rewarded)", () => {
    expect(computeControl([], [], "2026-12-01", "2026-12-07").controlScore).toBeNull();
  });
  it("combines the visible components", () => {
    const ss = [
      session({ session_date: "2026-12-01", duration_minutes: 100, intended_duration: 120, planned: true }),
      session({ session_date: "2026-12-02", duration_minutes: 200, intended_duration: 120, planned: false, broke_commitment: true }),
    ];
    const c = computeControl(ss, [], "2026-12-01", "2026-12-07");
    expect(c.withinIntendedPct).toBe(50);
    expect(c.exceededIntended).toBe(1);
    expect(c.unintendedPct).toBe(50);
    expect(c.commitmentBrokenPct).toBe(50);
    expect(c.controlScore).toBe(50);
  });
});

describe("goals", () => {
  const goal = (p: Partial<Goal>): Goal => ({ id: "g", goal_type: "max_daily_minutes", target_value: 120, config: {}, label: null, start_date: "2026-01-01", end_date: null, active: true, created_at: "", ...p });
  it("evaluates daily limits only on consumption days", () => {
    const ss = [session({ session_date: "2026-12-01", duration_minutes: 100 }), session({ session_date: "2026-12-02", duration_minutes: 150 })];
    const r = evaluateGoal(goal({}), ss, [], "2026-12-01", "2026-12-07");
    expect(r.evaluated).toBe(2);
    expect(r.met).toBe(1);
  });
  it("detects alternating-day breaks", () => {
    const ss = ["2026-12-01", "2026-12-02", "2026-12-04"].map((d) => session({ session_date: d, duration_minutes: 60 }));
    const r = evaluateGoal(goal({ goal_type: "non_consumption_days", target_value: null, config: { alternate: true } }), ss, [], "2026-12-01", "2026-12-07");
    expect(r.evaluated).toBe(3);
    expect(r.met).toBe(2);
  });
  it("checks sleep protection across midnight", () => {
    expect(sessionViolatesSleepTime(session({ session_date: "d", duration_minutes: 0, start_time: "22:00:00", end_time: "00:30:00" }), "23:30")).toBe(true);
    expect(sessionViolatesSleepTime(session({ session_date: "d", duration_minutes: 0, start_time: "20:00:00", end_time: "22:00:00" }), "23:30")).toBe(false);
    expect(sessionViolatesSleepTime(session({ session_date: "d", duration_minutes: 0, start_time: "23:00:00", end_time: "00:30:00" }), "01:00")).toBe(false);
  });
});

describe("consumption", () => {
  it("treats unrecorded days as unobserved, not as zero", () => {
    const ss = [session({ session_date: "2026-12-01", duration_minutes: 60 })];
    const cs = [checkin({ checkin_date: "2026-12-02" })];
    expect(consumptionFrequency(ss, cs, "2026-12-01", "2026-12-07")).toEqual({ observedDays: 2, consumptionDays: 1, totalDays: 7 });
  });
  it("leaves gaps for buckets without data", () => {
    const pts = averageSeries([checkin({ checkin_date: "2026-12-01", urge_score: 6 })], (c) => c.checkin_date, { urge: (c) => c.urge_score }, "2026-12-01", "2026-12-02", "day");
    expect(pts[0].urge).toBe(6);
    expect(pts[1].urge).toBeNull();
  });
  it("computes dashboard totals", () => {
    const ss = [session({ session_date: "2026-12-05", duration_minutes: 90 }), session({ session_date: "2026-12-05", duration_minutes: 30, session_type: "gooning", orgasm: false, orgasm_count: 0 })];
    const st = dashboardStats(ss, [], "2026-12-05", "2026-11-06", "2026-12-05");
    expect(st.minutesToday).toBe(120);
    expect(st.goonSessions).toBe(1);
    expect(st.longestSession?.duration_minutes).toBe(90);
  });
});

describe("severity", () => {
  const today = "2026-12-05";
  const days = eachDay(addDays(today, -27), today);
  const ass = <T,>(p: T) => ({ id: "a", assessment_date: today, created_at: today, answers_json: {}, ...p });
  const base = {
    sessions: days.filter((_, i) => i % 2 === 0).map((d) => session({ session_date: d, duration_minutes: 240, difficulty_stopping: 8, intended_duration: 120 })),
    checkins: days.map((d) => checkin({ checkin_date: d, urge_score: 8, intrusive_thought_score: 7, thought_frequency: 7 })),
    emotional: [ass({ companionship_score: 8, comfort_score: 8, separation_score: 8, emotional_attachment_score: 8 })],
    identity: [ass({ identity_association_score: 7, belonging_score: 7, identity_loss_concern: 7, identity_attachment_score: 7 })],
    dependency: [ass({ preoccupation_score: 7, emotional_reliance_score: 7, reward_comparison_score: 6, perceived_need_score: 8 })],
    functional: [ass({ education_impact: 50, work_impact: null, sleep_impact: 60, social_impact: 40, personal_development_impact: 50, overall_impact: 50, answers_json: { answers: {}, notApplicable: [] }, notes: null })],
    goals: [],
    previous: [],
    settings: DEFAULT_SETTINGS,
    today,
  };

  it("does not assign a level without enough data", () => {
    const r = computeSeverity({ ...base, checkins: base.checkins.slice(0, 3), sessions: [] });
    expect(r.level).toBeNull();
    expect(r.sufficiency.ok).toBe(false);
    expect(r.reason).toMatch(/not enough data/i);
  });

  it("assigns a first level with a stated reason", () => {
    const r = computeSeverity(base);
    expect(r.sufficiency.ok).toBe(true);
    expect(r.level).toBe(r.computedLevel);
    expect(r.reason).toMatch(/First level assigned/);
    expect(r.dimensions).toHaveLength(8);
  });

  it("keeps the level when the last change was too recent", () => {
    const first = computeSeverity(base);
    const prev = [{ ...first.scores, id: "p", assessment_date: addDays(today, -3), window_start: "", window_end: "", overall_score: 10, overall_monitoring_level: 1, previous_level: null, level_change_reason: "", observations: [], answers_json: {}, created_at: addDays(today, -3) }];
    const r = computeSeverity({ ...base, previous: prev });
    expect(r.level).toBe(1);
    expect(r.reason).toMatch(/last level change was 3 days ago/);
  });

  it("maps scores onto bands", () => {
    expect(levelForScore(0)).toBe(1);
    expect(levelForScore(39.9)).toBe(2);
    expect(levelForScore(80)).toBe(5);
  });
});

describe("insights and reports", () => {
  it("only states insights that have data behind them", () => {
    expect(generateInsights({ sessions: [], checkins: [], emotional: [], start: "2026-11-29", end: "2026-12-05" })).toEqual([]);
    const ss = [
      ...["2026-11-23", "2026-11-24"].map((d) => session({ session_date: d, duration_minutes: 60 })),
      ...["2026-12-01", "2026-12-02"].map((d) => session({ session_date: d, duration_minutes: 180 })),
    ];
    const ins = generateInsights({ sessions: ss, checkins: [], emotional: [], start: "2026-11-29", end: "2026-12-05" });
    expect(ins.find((i) => i.id === "avg-duration")?.direction).toBe("up");
  });
  it("reports check-in coverage so gaps are visible", () => {
    const { start, end } = periodBounds("weekly", "2026-12-05");
    const r = buildReport({ sessions: [], checkins: [checkin({ checkin_date: "2026-12-01" })], urges: [], thoughts: [], emotional: [], identity: [], dependency: [], functional: [], severity: [], goals: [], tz: "UTC" }, "weekly", start, end);
    expect(r.current.checkinsCompleted).toBe(1);
    expect(r.dataWarnings[0]).toMatch(/Only 1 of 7/);
  });
});
