import { describe, expect, it } from "vitest";
import { addDays, eachDay, localDateTimeToUtc, minutesBetweenTimes, rangeBounds, utcToLocalDateTime, weekStart } from "../dates";
import { DEFAULT_SETTINGS, type DailyCheckin, type Goal, type Session } from "../types";
import { compareGroups, mean, tTestPValue } from "./stats";
import { scoreDependency, scoreEmotional, scoreFunctional, scoreIdentity, impactCategory } from "./questionnaire-scoring";
import { computeControl } from "./control";
import { evaluateGoal, sessionViolatesSleepTime } from "./goals";
import { compareWithScreening, computeSeverity, directionOf, levelForScore, overallTrend, profileStatement } from "./severity";
import { BPS, CSBD19, scoreExternal, scoreInstrument } from "../instruments";
import { describeRule, occurrenceDates, occurrenceTimes } from "../planner/recurrence";
import { findConflicts, sleepLeftAfter } from "../planner/conflicts";
import { summariseRoutine } from "../planner/summary";
import type { Activity, ActivityCategory, UserPreferences } from "../types";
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
    postponed_study_work: false, broke_commitment: false, max_duration: null, limit_reflection: null, notes: null, created_at: "", updated_at: "", outcome: null, ...p,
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
    urges: [],
    thoughts: [],
    controls: [],
    goals: [],
    previous: [],
    settings: DEFAULT_SETTINGS,
    goalMode: "controlled_limit" as const,
    today,
    tz: "UTC",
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
    expect(r.reason).toMatch(/First estimate/);
    expect(r.dimensions).toHaveLength(13);
    expect(r.formulaVersion).toBe("severity-v3");
    expect(r.domains).toHaveLength(4);
    expect(r.report.profile?.statement).toBeTruthy();
    expect(r.report.summary).toMatch(/do not establish a medical diagnosis/);
  });

  it("only adds gooning measures to difficulty disengaging when there were gooning sessions", () => {
    const r = computeSeverity(base);
    const g = r.dimensions.find((d) => d.key === "difficulty_stopping")!;
    expect(g.inputs.some((i) => /gooning/i.test(i.label))).toBe(false);
  });

  it("gives every dimension its own classification, confidence and explanation", () => {
    const r = computeSeverity(base);
    const pre = r.dimensions.find((d) => d.key === "sexual_preoccupation")!;
    expect(pre.category).toBe("high");
    expect(pre.explanation).toMatch(/check-ins/);
    expect(pre.confidence?.level).not.toBe("none");
    const att = r.dimensions.find((d) => d.key === "control_attempts")!;
    // No snapshots, no goals: those inputs are missing, not zero.
    expect(att.inputs.filter((i) => i.value == null).length).toBeGreaterThan(0);
    expect(Array.isArray(att.missing) && att.missing.length).toBeTruthy();
  });

  it("marks dimensions without data as not estimated with no confidence", () => {
    const r = computeSeverity({ ...base, emotional: [] });
    const e = r.dimensions.find((d) => d.key === "emotional_attachment")!;
    expect(e.score).toBeNull();
    expect(e.confidence?.level).toBe("none");
    expect(e.explanation).toMatch(/Not estimated/);
  });

  it("does not treat lower consumption alone as overall improvement", () => {
    const t = overallTrend([
      { dimension: "consumption_intensity", label: "Consumption intensity", previous: 70, current: 40, direction: "improving" },
      { dimension: "loss_of_control", label: "Loss of control", previous: 60, current: 61, direction: "stable" },
    ]);
    expect(t).toMatch(/not treated as an overall improvement/);
  });

  it("reports attachment changes as higher/lower, not better/worse", () => {
    expect(directionOf("identity_attachment", 40, 60)).toBe("higher");
    expect(directionOf("loss_of_control", 60, 40)).toBe("improving");
    expect(directionOf("loss_of_control", 60, 62)).toBe("stable");
  });

  it("keeps the level when the last change was too recent", () => {
    const first = computeSeverity(base);
    const prev = [{
      consumption_intensity: null, loss_of_control: null, sexual_preoccupation: null, emotional_attachment: null, identity_attachment: null,
      psychological_reliance: null, disengagement_difficulty: null, functional_impairment: null,
      id: "p", assessment_date: addDays(today, -3), window_start: "", window_end: "", overall_score: 10, overall_monitoring_level: 1, previous_level: null,
      level_change_reason: "", observations: [], answers_json: {}, created_at: addDays(today, -3),
      formula_version: "severity-v2", dimension_scores: first.scores, category: "minimal" as const, confidence: "high" as const, confidence_score: 90, report_json: {},
    }];
    const r = computeSeverity({ ...base, previous: prev });
    expect(r.level).toBe(1);
    expect(r.reason).toMatch(/last change was 3 days ago/);
  });

  it("describes the shape of the profile without diagnosing", () => {
    expect(profileStatement([
      { key: "use", label: "Use", score: 30, category: "mild", dimensions: 3 },
      { key: "control", label: "Control", score: 20, category: "mild", dimensions: 4 },
      { key: "attachment", label: "Attachment", score: 75, category: "high", dimensions: 5 },
      { key: "impact", label: "Impact", score: 10, category: "minimal", dimensions: 1 },
    ])).toMatch(/not a sign of a disorder/);
  });

  it("compares the estimate with validated screening without mixing them", () => {
    const r = computeSeverity(base);
    const scr = { id: "s", kind: "validated" as const, instrument: "bps", instrument_version: "", completed_on: today, answers: {}, total: 2, subscales: {}, cutoff: 4,
      positive: false, interpretation: "", professional_role: null, outcome: null, diagnosis: null, notes: "", created_at: today, updated_at: today };
    const cmp = compareWithScreening({ ...r.scores, loss_of_control: 80 }, [scr], today);
    expect(cmp[0].agreement).toBe("differs");
    expect(cmp[0].text).toMatch(/does not rule problems out/);
    const withScreen = computeSeverity({ ...base, screenings: [scr] });
    expect(withScreen.overallScore).toBe(r.overallScore);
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

// ---------------------------------------------------------------------------
// Planner
// ---------------------------------------------------------------------------

const rule = (p: Record<string, unknown>) => ({ recurrence_type: "daily", weekdays: [], start_date: "2026-11-30", end_date: null, interval: 1, enabled: true, exception_dates: [], ...p }) as Parameters<typeof occurrenceDates>[0];

describe("recurrence", () => {
  it("expands weekdays, weekends and specific weekdays", () => {
    expect(occurrenceDates(rule({ recurrence_type: "weekdays" }), "2026-11-30", "2026-12-06")).toHaveLength(5);
    expect(occurrenceDates(rule({ recurrence_type: "weekends" }), "2026-11-30", "2026-12-06")).toEqual(["2026-12-05", "2026-12-06"]);
    expect(occurrenceDates(rule({ recurrence_type: "weekly", weekdays: [0, 2] }), "2026-11-30", "2026-12-13")).toEqual(["2026-11-30", "2026-12-02", "2026-12-07", "2026-12-09"]);
  });
  it("supports every-N-weeks, every-N-days, end dates and exceptions", () => {
    expect(occurrenceDates(rule({ recurrence_type: "weekly", weekdays: [0], interval: 2 }), "2026-11-30", "2026-12-28")).toEqual(["2026-11-30", "2026-12-14", "2026-12-28"]);
    expect(occurrenceDates(rule({ recurrence_type: "interval", interval: 3 }), "2026-11-30", "2026-12-08")).toEqual(["2026-11-30", "2026-12-03", "2026-12-06"]);
    expect(occurrenceDates(rule({ end_date: "2026-12-01", exception_dates: ["2026-11-30"] }), "2026-11-25", "2026-12-10")).toEqual(["2026-12-01"]);
    expect(occurrenceDates(rule({ enabled: false }), "2026-11-30", "2026-12-06")).toEqual([]);
  });
  it("handles occurrences that cross midnight in the user's timezone", () => {
    const t = occurrenceTimes({ start_time: "23:00", end_time: "06:00", timezone: "Europe/Amsterdam" }, "2026-12-01");
    expect(t.start).toBe("2026-12-01T22:00:00.000Z");
    expect(t.end).toBe("2026-12-02T05:00:00.000Z");
  });
  it("describes rules in plain language", () => {
    expect(describeRule(rule({ recurrence_type: "weekly", weekdays: [4, 0, 2] }))).toBe("Every Mon, Wed and Fri");
  });
});

const prefs = {
  user_id: "u", goal_mode: "controlled_limit", target_bedtime: "23:00", target_wake: "06:00", min_sleep_minutes: 360, preferred_sleep_minutes: 480,
  focus_start: "10:00", focus_end: "14:00", weekly_study_target_minutes: 2400, weekly_work_target_minutes: 900, weekly_household_target_minutes: 480,
  weekly_exercise_target_minutes: null, default_intended_minutes: null, default_max_minutes: null, planner_day_start: "05:00", planner_day_end_hour: 26,
  discreet_reminders: true, info_panel: true, dashboard_hidden: [], routine_setup_done: true,
} satisfies UserPreferences;

const cats: ActivityCategory[] = [
  { id: "uni", name: "University", group_key: "education", color: "#2a78d6", weekly_target_minutes: null, protected: true, sort_order: 0 },
  { id: "gym", name: "Gym", group_key: "health", color: "#008300", weekly_target_minutes: null, protected: false, sort_order: 1 },
];

function act(p: Partial<Activity> & { start_datetime: string; end_datetime: string }): Activity {
  const mins = (new Date(p.end_datetime).getTime() - new Date(p.start_datetime).getTime()) / 60000;
  return {
    id: Math.random().toString(36), title: "Block", category_id: "uni", kind: "regular", planned_duration: mins, actual_duration: null, priority: "normal",
    status: "planned", description: null, notes: null, recurrence_rule_id: null, occurrence_date: null, is_exception: false, hidden: false, unplanned: false,
    deviation_reason: null, max_duration: null, reminders: {}, related_session_id: null, rescheduled_from: null, created_at: "", updated_at: "", ...p,
  };
}

describe("conflicts", () => {
  it("warns when a planned session would displace a protected activity", () => {
    const uni = act({ start_datetime: "2026-12-07T09:00:00.000Z", end_datetime: "2026-12-07T15:00:00.000Z" });
    const c = findConflicts({ kind: "femdom_planned", start_datetime: "2026-12-07T14:00:00.000Z", end_datetime: "2026-12-07T16:00:00.000Z" }, [uni], new Map(cats.map((x) => [x.id, x])), prefs, "UTC");
    expect(c.some((x) => x.kind === "overlap" && x.severity === "warning")).toBe(true);
  });
  it("warns when a session would cut sleep below the minimum, including at the maximum duration", () => {
    expect(sleepLeftAfter("2026-12-08T01:30:00.000Z", prefs, "UTC").minutes).toBe(270);
    const late = findConflicts({ kind: "femdom_planned", start_datetime: "2026-12-07T23:00:00.000Z", end_datetime: "2026-12-08T01:00:00.000Z" }, [], new Map(), prefs, "UTC");
    expect(late.some((x) => x.kind === "sleep_window")).toBe(true);
    const maxOnly = findConflicts({ kind: "femdom_planned", start_datetime: "2026-12-07T21:00:00.000Z", end_datetime: "2026-12-07T22:00:00.000Z", max_duration: 300 }, [], new Map(), prefs, "UTC");
    expect(maxOnly.some((x) => x.kind === "sleep_window_if_max")).toBe(true);
  });
});

describe("planned versus actual", () => {
  const input = (activities: Activity[], sessions: Session[] = []) => ({ activities, categories: cats, sessions, checkins: [], prefs, tz: "UTC", now: "2026-12-07T23:00:00.000Z" });
  it("never counts unrecorded activities as missed or done", () => {
    const s = summariseRoutine(input([act({ start_datetime: "2026-12-07T09:00:00.000Z", end_datetime: "2026-12-07T11:00:00.000Z" })]), "2026-12-07", "2026-12-07");
    expect(s.counts.unrecorded).toBe(1);
    expect(s.adherence).toBeNull();
  });
  it("excludes unavoidable changes from adherence", () => {
    const s = summariseRoutine(input([
      act({ start_datetime: "2026-12-07T09:00:00.000Z", end_datetime: "2026-12-07T11:00:00.000Z", status: "completed" }),
      act({ start_datetime: "2026-12-07T12:00:00.000Z", end_datetime: "2026-12-07T14:00:00.000Z", status: "skipped", deviation_reason: "unavoidable" }),
      act({ start_datetime: "2026-12-07T15:00:00.000Z", end_datetime: "2026-12-07T17:00:00.000Z", status: "partial", actual_duration: 60, deviation_reason: "consumption" }),
    ]), "2026-12-07", "2026-12-07");
    expect(s.adherence).toBe(75); // (120 + 60) / (120 + 120)
    expect(s.displacedMinutes).toBe(60);
    expect(s.deviations.unavoidable).toBe(1);
  });
  it("counts session overlap with unfinished planned activities as displaced time", () => {
    const study = act({ start_datetime: "2026-12-07T19:00:00.000Z", end_datetime: "2026-12-07T21:00:00.000Z" });
    const s = summariseRoutine(input([study], [session({ session_date: "2026-12-07", start_time: "20:00:00", end_time: "22:00:00", duration_minutes: 120 })]), "2026-12-07", "2026-12-07");
    expect(s.displacedMinutes).toBe(60);
    expect(s.consumption.unplannedSessions).toBe(1);
  });
});


describe("validated screening instruments", () => {
  it("scores the BPS with the published rule (sum 0-10, cut-off 4)", () => {
    const a = { bps1: 1, bps2: 1, bps3: 1, bps4: 1, bps5: 0 };
    const r = scoreInstrument(BPS, a);
    expect(r.total).toBe(4);
    expect(r.positive).toBe(true);
    expect(scoreInstrument(BPS, { ...a, bps4: 0 }).positive).toBe(false);
  });

  it("does not prorate incomplete questionnaires", () => {
    const r = scoreInstrument(BPS, { bps1: 2, bps2: 2 });
    expect(r.complete).toBe(false);
    expect(r.total).toBeNull();
    expect(r.positive).toBeNull();
  });

  it("rejects values outside the response scale", () => {
    const r = scoreInstrument(BPS, { bps1: 3, bps2: 0, bps3: 0, bps4: 0, bps5: 0 });
    expect(r.complete).toBe(false);
  });

  it("scores the CSBD-19 total (19-76, cut-off 50) and its five factors", () => {
    expect(CSBD19.items).toHaveLength(19);
    const all = (v: number) => Object.fromEntries(CSBD19.items.map((i) => [i.id, v]));
    expect(scoreInstrument(CSBD19, all(1)).total).toBe(19);
    expect(scoreInstrument(CSBD19, all(4)).total).toBe(76);
    const mid = scoreInstrument(CSBD19, { ...all(3), c1: 1, c2: 1, c3: 1, s1: 1 });
    expect(mid.total).toBe(49);
    expect(mid.positive).toBe(false);
    expect(scoreInstrument(CSBD19, { ...all(3), c1: 1, c2: 1, c3: 1, s1: 2 }).total).toBe(50);
    expect(scoreInstrument(CSBD19, { ...all(3), c1: 1, c2: 1, c3: 1, s1: 2 }).positive).toBe(true);
    const f = scoreInstrument(CSBD19, all(2)).factors;
    expect(f.map((x) => x.key)).toEqual(["control", "salience", "relapse", "dissatisfaction", "negative_consequences"]);
    expect(f.find((x) => x.key === "negative_consequences")?.sum).toBe(14);
    expect(scoreInstrument(CSBD19, all(0)).complete).toBe(false);
  });

  it("checks external totals against the instrument range", () => {
    expect(scoreExternal("ppcs18", 80, null).positive).toBe(true);
    expect(scoreExternal("ppcs18", 75, null).positive).toBe(false);
    expect(scoreExternal("ppcs18", 10, null).problem).toMatch(/18 to 126/);
    expect(scoreExternal("other", 12, null).positive).toBeNull();
  });
});
