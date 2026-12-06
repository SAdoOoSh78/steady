// Zod schemas shared by forms (client) and server actions (server re-validates everything).

import { z } from "zod";
import { isISODate } from "./dates";
import { MOTIVATION_VALUES, TRIGGER_VALUES } from "./domain";

export const scale = z.number().int().min(0).max(10);
export const optScale = scale.nullable();
export const isoDate = z.string().refine(isISODate, "Enter a valid date");
export const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, "Enter a valid time");
export const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Enter a valid date and time");
const minutes = (max = 1440) => z.number().int().min(0).max(max);
const text = (max: number) => z.string().max(max, `Keep this under ${max} characters`).nullable();
const yesNo = z.boolean().nullable();

/** Strips control characters (except newline/tab), trims, and turns empty strings into null. */
export function cleanText(v: string | null | undefined): string | null {
  if (v == null) return null;
  const s = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  return s.length ? s : null;
}

export function cleanStrings<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) out[k] = typeof v === "string" ? cleanText(v) : v;
  return out as T;
}

// ---------------------------------------------------------------------------
export const sessionSchema = z
  .object({
    session_date: isoDate,
    start_time: time,
    end_time: time,
    session_type: z.enum(["orgasm", "gooning", "other"]),
    masturbation: z.boolean(),
    orgasm: z.boolean(),
    orgasm_count: z.number().int().min(0).max(20).nullable(),
    urge_before: optScale,
    arousal_before: optScale,
    intended_duration: z.number().int().min(1).max(1440).nullable(),
    difficulty_stopping: optScale,
    lost_track_of_time: z.boolean(),
    motivations: z.array(z.enum(MOTIVATION_VALUES as [string, ...string[]])).max(12),
    motivation_other: text(200),
    planned: yesNo,
    stop_attempts: z.number().int().min(0).max(50),
    postponed_stopping: z.boolean(),
    cancelled_plans: z.boolean(),
    sacrificed_sleep: z.boolean(),
    postponed_study_work: z.boolean(),
    broke_commitment: z.boolean(),
    max_duration: z.number().int().min(1).max(1440).nullable(),
    limit_reflection: text(2000),
    notes: text(4000),
  })
  .superRefine((v, ctx) => {
    if (v.start_time.slice(0, 5) === v.end_time.slice(0, 5)) ctx.addIssue({ code: "custom", path: ["end_time"], message: "End time must differ from start time" });
    if (v.session_type === "orgasm" && !v.orgasm) ctx.addIssue({ code: "custom", path: ["orgasm"], message: "An orgasm session ends with orgasm" });
    if (v.session_type === "gooning" && v.orgasm) ctx.addIssue({ code: "custom", path: ["orgasm"], message: "A gooning session is without orgasm" });
    if (!v.orgasm && (v.orgasm_count ?? 0) > 0) ctx.addIssue({ code: "custom", path: ["orgasm_count"], message: "Orgasm count requires orgasm" });
    if (v.max_duration != null && v.intended_duration != null && v.max_duration < v.intended_duration) ctx.addIssue({ code: "custom", path: ["max_duration"], message: "The maximum cannot be shorter than the intended duration" });
  });
export type SessionInput = z.infer<typeof sessionSchema>;

export const outcomeSchema = z.object({
  satisfaction: scale,
  sexual_fulfilment: scale,
  emotional_comfort: scale,
  emptiness: scale,
  loneliness: scale,
  guilt: scale,
  desire_to_return: scale,
  desire_to_continue: scale,
  relaxation: optScale,
  sexual_incompleteness: optScale,
  missing_fantasy_world: optScale,
  want_more_stimulation: optScale,
});
export type OutcomeInput = z.infer<typeof outcomeSchema>;

// ---------------------------------------------------------------------------
export const checkinSchema = z.object({
  checkin_date: isoDate,
  consumed: z.boolean(),
  session_count: z.number().int().min(0).max(50),
  total_consumption_minutes: minutes(),
  masturbated: z.boolean(),
  orgasmed: z.boolean(),
  gooned: z.boolean(),
  urge_score: optScale,
  urge_enter_world: optScale,
  urge_difficulty_resisting: optScale,
  urge_emotional_comfort: optScale,
  urge_prolonged_immersion: optScale,
  thought_frequency: optScale,
  intrusive_thought_score: optScale,
  thought_redirect_difficulty: optScale,
  thought_next_session_minutes: minutes().nullable(),
  thoughts_interrupted: yesNo,
  thought_duration_minutes: minutes().nullable(),
  thought_interference: optScale,
  concentration: optScale,
  fatigue: optScale,
  consumption_distress: optScale,
  happiness: optScale,
  sadness: optScale,
  loneliness: optScale,
  boredom: optScale,
  stress: optScale,
  anxiety: optScale,
  emotional_emptiness: optScale,
  satisfaction: optScale,
  motivation: optScale,
  bedtime: time.nullable(),
  wake_time: time.nullable(),
  sleep_duration: minutes().nullable(),
  sleep_quality: optScale,
  consumption_delayed_bedtime: yesNo,
  thoughts_affected_sleep: yesNo,
  study_hours: z.number().min(0).max(24).nullable(),
  work_hours: z.number().min(0).max(24).nullable(),
  exercise_minutes: minutes().nullable(),
  social_interaction_minutes: minutes().nullable(),
  household_done: yesNo,
  household_minutes: minutes().nullable(),
  important_tasks_completed: z.number().int().min(0).max(100).nullable(),
  tasks_postponed: z.number().int().min(0).max(100).nullable(),
  interfered_commitments: yesNo,
  functional_notes: text(4000),
});
export type CheckinInput = z.infer<typeof checkinSchema>;

// ---------------------------------------------------------------------------
export const urgeSchema = z.object({
  occurred_at_local: localDateTime,
  intensity: scale,
  duration_minutes: minutes().nullable(),
  trigger_categories: z.array(z.enum(TRIGGER_VALUES as [string, ...string[]])).max(14),
  trigger_other: text(200),
  emotional_state: text(200),
  resulted_in_consumption: z.boolean(),
  resisted: z.boolean(),
  redirected_attention: z.boolean(),
  notes: text(4000),
});
export type UrgeInput = z.infer<typeof urgeSchema>;

export const thoughtSchema = z.object({
  occurred_at_local: localDateTime,
  intensity: scale,
  frequency: z.number().int().min(1).max(500).nullable(),
  duration_minutes: minutes().nullable(),
  context: text(200),
  concentration_interference: optScale,
  redirection_difficulty: optScale,
  led_to_urge: z.boolean(),
  notes: text(4000),
});
export type ThoughtInput = z.infer<typeof thoughtSchema>;

// ---------------------------------------------------------------------------
export const answersSchema = z.record(z.string().regex(/^[a-z]\d{1,2}$/), scale);

export const questionnaireSchema = z.object({
  assessment_date: isoDate,
  answers: answersSchema,
});

export const functionalSchema = z.object({
  assessment_date: isoDate,
  answers: answersSchema,
  notApplicable: z.array(z.enum(["education", "work"])),
  notes: text(4000),
});

export const controlSnapshotSchema = z.object({
  period_days: z.number().int().min(7).max(90),
  unsuccessful_control_attempts: z.number().int().min(0).max(1000),
  reduction_attempts: z.number().int().min(0).max(1000),
  returned_after_attempt: z.number().int().min(0).max(1000),
  self_rated_difficulty: optScale,
  notes: text(1000),
});

// ---------------------------------------------------------------------------
export const goalSchema = z
  .object({
    goal_type: z.enum(["max_session_minutes", "max_daily_minutes", "weekly_minutes", "weekly_days", "non_consumption_days", "sleep_protection", "protected_commitment", "break_period"]),
    target_value: z.number().min(0).max(100000).nullable(),
    config: z.object({
      weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
      alternate: z.boolean().optional(),
      time: time.optional(),
    }),
    label: text(200),
    start_date: isoDate,
    end_date: isoDate.nullable(),
    active: z.boolean(),
  })
  .superRefine((v, ctx) => {
    const needsTarget = ["max_session_minutes", "max_daily_minutes", "weekly_minutes", "weekly_days"].includes(v.goal_type);
    if (needsTarget && (v.target_value == null || v.target_value <= 0)) ctx.addIssue({ code: "custom", path: ["target_value"], message: "Enter a target" });
    if (v.goal_type === "weekly_days" && (v.target_value ?? 0) > 7) ctx.addIssue({ code: "custom", path: ["target_value"], message: "At most 7 days" });
    if (v.goal_type === "non_consumption_days" && !v.config.alternate && !(v.config.weekdays?.length)) ctx.addIssue({ code: "custom", path: ["config"], message: "Choose weekdays or alternating days" });
    if (v.goal_type === "sleep_protection" && !v.config.time) ctx.addIssue({ code: "custom", path: ["config"], message: "Choose a time" });
    if (v.goal_type === "protected_commitment" && !v.label) ctx.addIssue({ code: "custom", path: ["label"], message: "Describe the commitment" });
    if (v.end_date && v.end_date < v.start_date) ctx.addIssue({ code: "custom", path: ["end_date"], message: "End date must be after start date" });
    if (v.goal_type === "break_period" && !v.end_date) ctx.addIssue({ code: "custom", path: ["end_date"], message: "A temporary break needs an end date" });
  });
export type GoalInput = z.infer<typeof goalSchema>;

export const reminderSchema = z.object({
  reminder_type: z.enum(["daily_checkin", "record_session", "review_limit", "protect_bedtime", "weekly_assessment", "daily_reflection", "weekly_review"]),
  reminder_time: time,
  weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  label: text(80),
  enabled: z.boolean(),
});
export type ReminderInput = z.infer<typeof reminderSchema>;

function validTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const settingsSchema = z.object({
  timezone: z.string().min(1).max(64).refine(validTimeZone, "Unknown timezone"),
  preferred_theme: z.enum(["light", "dark", "system"]),
  assessmentWindowDays: z.number().int().min(14).max(90),
  minCheckins: z.number().int().min(1).max(90),
  minObservedDays: z.number().int().min(1).max(90),
  questionnaireMaxAgeDays: z.number().int().min(7).max(180),
  minDimensions: z.number().int().min(3).max(14),
  minDaysBetweenLevelChanges: z.number().int().min(0).max(90),
  levelHysteresis: z.number().min(0).max(10),
  consumptionCeilingMinutes: z.number().int().min(30).max(1440),
  retentionDays: z.number().int().min(30).max(3650).nullable(),
  aiConsent: z.boolean(),
});
export type SettingsInput = z.infer<typeof settingsSchema>;

export const baselineItemSchema = z.object({
  category: z.enum(["measurement", "observation", "attempt"]),
  label: z.string().min(1).max(200),
  value_text: z.string().max(500),
  value_min: z.number().nullable(),
  value_max: z.number().nullable(),
  unit: text(40),
  period_note: text(200),
  sort_order: z.number().int().min(0).max(1000),
});
export type BaselineItemInput = z.infer<typeof baselineItemSchema>;

export const authSchema = z.object({
  email: z.email("Enter a valid email address").max(254),
  password: z.string().min(10, "Use at least 10 characters").max(128),
});

/** Signing in: an existing account may predate the 10-character rule, so only require a password. */
export const loginSchema = z.object({
  email: z.email("Enter a valid email address").max(254),
  password: z.string().min(1, "Enter your password").max(128),
});

export const emailOnlySchema = z.object({ email: z.email("Enter a valid email address").max(254) });
export const newPasswordSchema = z.object({ password: z.string().min(10, "Use at least 10 characters").max(128) });

// ---------------------------------------------------------------------------
// Planner, preferences, reflections and templates
// ---------------------------------------------------------------------------
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Choose a colour");
const kind = z.enum(["regular", "femdom_planned", "femdom_reflection", "non_consumption"]);
const priority = z.enum(["low", "normal", "high", "critical"]);
const optMinutes = z.number().int().min(1).max(1440).nullable();

export const remindersSchema = z.object({
  pre: z.number().int().min(1).max(240).nullable().optional(),
  intendedStop: z.boolean().optional(),
  finalStop: z.boolean().optional(),
  post: z.number().int().min(0).max(240).nullable().optional(),
});

export const categorySchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(60),
  group_key: z.enum(["education", "work", "health", "sleep", "development", "responsibilities", "social", "femdom", "free_time", "other"]),
  color: hex,
  weekly_target_minutes: z.number().int().min(0).max(10080).nullable(),
  protected: z.boolean(),
  sort_order: z.number().int().min(0).max(10000),
});
export type CategoryInput = z.infer<typeof categorySchema>;

/** A planned block, in the user's local wall-clock time. */
export const activitySchema = z
  .object({
    title: z.string().trim().min(1, "Enter a title").max(120),
    category_id: z.uuid().nullable(),
    kind,
    start_local: localDateTime,
    end_local: localDateTime,
    priority,
    status: z.enum(["planned", "in_progress", "completed", "partial", "skipped", "rescheduled"]),
    actual_duration: z.number().int().min(0).max(1440).nullable(),
    deviation_reason: z.enum(["unavoidable", "consumption", "choice", "other"]).nullable(),
    description: text(1000),
    notes: text(2000),
    max_duration: optMinutes,
    reminders: remindersSchema,
    unplanned: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.end_local <= v.start_local) ctx.addIssue({ code: "custom", path: ["end_local"], message: "End must be after start" });
    const mins = (new Date(v.end_local + ":00Z").getTime() - new Date(v.start_local + ":00Z").getTime()) / 60000;
    if (mins > 1440) ctx.addIssue({ code: "custom", path: ["end_local"], message: "An activity can last at most 24 hours" });
    if (v.status === "partial" && v.actual_duration == null) ctx.addIssue({ code: "custom", path: ["actual_duration"], message: "Enter how long it actually took" });
    if (v.max_duration != null && v.max_duration < mins) ctx.addIssue({ code: "custom", path: ["max_duration"], message: "The maximum cannot be shorter than the planned duration" });
  });
export type ActivityInput = z.infer<typeof activitySchema>;

export const ruleSchema = z
  .object({
    recurrence_type: z.enum(["daily", "weekdays", "weekends", "weekly", "interval"]),
    weekdays: z.array(z.number().int().min(0).max(6)).max(7),
    start_date: isoDate,
    end_date: isoDate.nullable(),
    interval: z.number().int().min(1).max(52),
    enabled: z.boolean(),
    title: z.string().trim().min(1, "Enter a title").max(120),
    category_id: z.uuid().nullable(),
    kind,
    start_time: time,
    end_time: time,
    priority,
    description: text(1000),
    max_duration: optMinutes,
    reminders: remindersSchema,
    exception_dates: z.array(isoDate).max(366),
  })
  .superRefine((v, ctx) => {
    if (v.recurrence_type === "weekly" && v.weekdays.length === 0) ctx.addIssue({ code: "custom", path: ["weekdays"], message: "Choose at least one weekday" });
    if (v.start_time.slice(0, 5) === v.end_time.slice(0, 5)) ctx.addIssue({ code: "custom", path: ["end_time"], message: "End time must differ from start time" });
    if (v.end_date && v.end_date < v.start_date) ctx.addIssue({ code: "custom", path: ["end_date"], message: "End date must be after start date" });
  });
export type RuleInput = z.infer<typeof ruleSchema>;

export const preferencesSchema = z
  .object({
    goal_mode: z.enum(["track_only", "reduce_gradually", "controlled_limit", "non_consumption_days", "temporary_break", "abstinence"]),
    target_bedtime: time,
    target_wake: time,
    min_sleep_minutes: z.number().int().min(180).max(720),
    preferred_sleep_minutes: z.number().int().min(180).max(720),
    focus_start: time,
    focus_end: time,
    weekly_study_target_minutes: z.number().int().min(0).max(10080).nullable(),
    weekly_work_target_minutes: z.number().int().min(0).max(10080).nullable(),
    weekly_household_target_minutes: z.number().int().min(0).max(10080).nullable(),
    weekly_exercise_target_minutes: z.number().int().min(0).max(10080).nullable(),
    default_intended_minutes: optMinutes,
    default_max_minutes: optMinutes,
    planner_day_start: time,
    planner_day_end_hour: z.number().int().min(18).max(30),
    discreet_reminders: z.boolean(),
    info_panel: z.boolean(),
    dashboard_hidden: z.array(z.string().max(40)).max(60),
    routine_setup_done: z.boolean(),
  })
  .partial()
  .superRefine((v, ctx) => {
    if (v.min_sleep_minutes != null && v.preferred_sleep_minutes != null && v.min_sleep_minutes > v.preferred_sleep_minutes)
      ctx.addIssue({ code: "custom", path: ["min_sleep_minutes"], message: "Minimum sleep cannot exceed the preferred amount" });
  });
export type PreferencesInput = z.infer<typeof preferencesSchema>;

export const dailyReflectionSchema = z.object({
  summary_date: isoDate,
  went_well: text(2000),
  postponed: text(2000),
  femdom_interfered: z.enum(["no", "somewhat", "yes"]).nullable(),
  followed_limits: z.enum(["yes", "partly", "no", "no_limit"]).nullable(),
  change_tomorrow: text(2000),
});
export type DailyReflectionInput = z.infer<typeof dailyReflectionSchema>;

export const weeklyReflectionSchema = z.object({
  week_start: isoDate,
  went_well: text(2000),
  challenges: text(2000),
  femdom_interfered: z.enum(["no", "somewhat", "yes"]).nullable(),
  next_week_focus: text(2000),
});
export type WeeklyReflectionInput = z.infer<typeof weeklyReflectionSchema>;

export const templateSchema = z.object({
  kind: z.enum(["session", "checkin", "assessment", "activity", "goal"]),
  name: z.string().trim().min(1, "Enter a name").max(80),
  payload: z.record(z.string().max(60), z.unknown()).refine((p) => JSON.stringify(p).length <= 15000, "Template is too large"),
  sort_order: z.number().int().min(0).max(10000),
});
export type TemplateInput = z.infer<typeof templateSchema>;

// ---- Screening instruments and professional assessments ------------------
export const validatedScreeningSchema = z.object({
  instrument: z.enum(["bps", "csbd19"]),
  completed_on: isoDate,
  answers: z.record(z.string().max(10), z.number().int().min(0).max(4)),
  notes: z.string().trim().max(4000).default(""),
});
export type ValidatedScreeningInput = z.input<typeof validatedScreeningSchema>;

export const externalScreeningSchema = z.object({
  instrument: z.enum(["ppcs18", "other"]),
  name: z.string().trim().max(80).default(""),
  completed_on: isoDate,
  total: z.number().min(0).max(1000),
  cutoff: z.number().min(0).max(1000).nullable().default(null),
  source: z.string().trim().max(300).default(""),
  notes: z.string().trim().max(4000).default(""),
}).refine((v) => v.instrument !== "other" || v.name.length > 0, { message: "Enter the instrument's name", path: ["name"] });
export type ExternalScreeningInput = z.input<typeof externalScreeningSchema>;

export const professionalSchema = z.object({
  completed_on: isoDate,
  professional_role: z.string().trim().min(1, "Choose who assessed you").max(80),
  outcome: z.enum(["diagnosis_given", "no_diagnosis", "ongoing", "other"]),
  diagnosis: z.string().trim().max(200).default(""),
  notes: z.string().trim().max(4000).default(""),
});
export type ProfessionalInput = z.input<typeof professionalSchema>;
