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
    notes: text(4000),
  })
  .superRefine((v, ctx) => {
    if (v.start_time.slice(0, 5) === v.end_time.slice(0, 5)) ctx.addIssue({ code: "custom", path: ["end_time"], message: "End time must differ from start time" });
    if (v.session_type === "orgasm" && !v.orgasm) ctx.addIssue({ code: "custom", path: ["orgasm"], message: "An orgasm session ends with orgasm" });
    if (v.session_type === "gooning" && v.orgasm) ctx.addIssue({ code: "custom", path: ["orgasm"], message: "A gooning session is without orgasm" });
    if (!v.orgasm && (v.orgasm_count ?? 0) > 0) ctx.addIssue({ code: "custom", path: ["orgasm_count"], message: "Orgasm count requires orgasm" });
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
  self_rated_difficulty: optScale,
  notes: text(1000),
});

// ---------------------------------------------------------------------------
export const goalSchema = z
  .object({
    goal_type: z.enum(["max_session_minutes", "max_daily_minutes", "weekly_minutes", "weekly_days", "non_consumption_days", "sleep_protection", "protected_commitment"]),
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
  });
export type GoalInput = z.infer<typeof goalSchema>;

export const reminderSchema = z.object({
  reminder_type: z.enum(["daily_checkin", "record_session", "review_limit", "protect_bedtime", "weekly_assessment"]),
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
  minDimensions: z.number().int().min(3).max(8),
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
