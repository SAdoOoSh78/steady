// Labels and option lists shared by forms, charts and reports.

import type { ActivityKind, ActivityStatus, CategoryGroup, DeviationReason, GoalMode, GoalType, Priority, RecurrenceType, ReminderType, SessionType } from "./types";

export const SESSION_TYPES: { value: SessionType; label: string; description: string }[] = [
  { value: "orgasm", label: "Orgasm session", description: "Ended with orgasm." },
  { value: "gooning", label: "Gooning (no orgasm)", description: "Prolonged stimulation without orgasm." },
  { value: "other", label: "Other", description: "Neither of the above, e.g. watching without masturbation." },
];

export const SESSION_TYPE_LABEL: Record<SessionType, string> = {
  orgasm: "Orgasm",
  gooning: "Gooning",
  other: "Other",
};

export const MOTIVATIONS = [
  { value: "sexual_desire", label: "Sexual desire" },
  { value: "sexual_stimulation", label: "Sexual stimulation" },
  { value: "curiosity", label: "Curiosity" },
  { value: "emotional_comfort", label: "Emotional comfort" },
  { value: "companionship", label: "Companionship" },
  { value: "loneliness", label: "Loneliness" },
  { value: "boredom", label: "Boredom" },
  { value: "stress_relief", label: "Stress relief" },
  { value: "escaping_responsibilities", label: "Escaping everyday responsibilities" },
  { value: "fantasy_world", label: "Desire to enter the femdom fantasy world" },
  { value: "habit", label: "Habit or routine" },
  { value: "other", label: "Other" },
] as const;
export const MOTIVATION_VALUES = MOTIVATIONS.map((m) => m.value);
export const MOTIVATION_LABEL = Object.fromEntries(MOTIVATIONS.map((m) => [m.value, m.label])) as Record<string, string>;

export const TRIGGERS = [
  { value: "loneliness", label: "Loneliness" },
  { value: "boredom", label: "Boredom" },
  { value: "stress", label: "Stress" },
  { value: "sexual_desire", label: "Sexual desire" },
  { value: "being_alone", label: "Being alone" },
  { value: "at_computer", label: "Being at the computer" },
  { value: "late_night", label: "Late-night hours" },
  { value: "after_studying", label: "After studying" },
  { value: "after_work", label: "After work" },
  { value: "after_exercise", label: "After exercise" },
  { value: "memories_fantasies", label: "Memories or fantasies" },
  { value: "anticipation", label: "Anticipation of the next session" },
  { value: "previous_session", label: "Previous session" },
  { value: "other", label: "Other" },
] as const;
export const TRIGGER_VALUES = TRIGGERS.map((t) => t.value);
export const TRIGGER_LABEL = Object.fromEntries(TRIGGERS.map((t) => [t.value, t.label])) as Record<string, string>;

export const GOAL_TYPES: { value: GoalType; label: string; unit: string; help: string }[] = [
  { value: "max_session_minutes", label: "Maximum session duration", unit: "minutes", help: "Each session should end within this many minutes." },
  { value: "max_daily_minutes", label: "Maximum daily consumption", unit: "minutes", help: "Total minutes on any one day." },
  { value: "weekly_minutes", label: "Weekly consumption target", unit: "minutes", help: "Total minutes per week (Mon–Sun)." },
  { value: "weekly_days", label: "Consumption days per week", unit: "days", help: "Maximum number of days with any session per week." },
  { value: "non_consumption_days", label: "Non-consumption days", unit: "", help: "Chosen weekdays without sessions, or alternating days." },
  { value: "sleep_protection", label: "Sleep protection time", unit: "time", help: "No session should run past this time." },
  { value: "protected_commitment", label: "Protected commitment", unit: "", help: "A study or work commitment that should not be sacrificed." },
  { value: "break_period", label: "Temporary break", unit: "", help: "No consumption between the start and end date. Evaluated only on recorded days." },
];
export const GOAL_TYPE_LABEL = Object.fromEntries(GOAL_TYPES.map((g) => [g.value, g.label])) as Record<GoalType, string>;

/** Editable templates based on earlier personal experiments — offered, never imposed. */
export const GOAL_TEMPLATES: { name: string; description: string; goal: { goal_type: GoalType; target_value: number | null; config: Record<string, unknown>; label: string } }[] = [
  {
    name: "Two-hour daily limit",
    description: "A previous experiment: no more than 2 hours of consumption on any day.",
    goal: { goal_type: "max_daily_minutes", target_value: 120, config: {}, label: "Two-hour daily limit" },
  },
  {
    name: "Alternating days",
    description: "A previous experiment: consumption days alternate with non-consumption days.",
    goal: { goal_type: "non_consumption_days", target_value: null, config: { alternate: true }, label: "Alternating days" },
  },
  {
    name: "Two-hour session limit",
    description: "A previous experiment: each session limited to two hours.",
    goal: { goal_type: "max_session_minutes", target_value: 120, config: {}, label: "Two-hour sessions" },
  },
];

export const REMINDER_TYPES: { value: ReminderType; label: string; defaultTime: string; defaultText: string }[] = [
  { value: "daily_checkin", label: "Complete the daily check-in", defaultTime: "21:30", defaultText: "Time for today's check-in" },
  { value: "record_session", label: "Record a session", defaultTime: "22:30", defaultText: "Anything to log?" },
  { value: "review_limit", label: "Review a personal limit", defaultTime: "19:00", defaultText: "Review today's plan" },
  { value: "protect_bedtime", label: "Protect bedtime", defaultTime: "23:00", defaultText: "Wind-down time" },
  { value: "weekly_assessment", label: "Complete a weekly assessment", defaultTime: "18:00", defaultText: "Weekly review is open" },
  { value: "daily_reflection", label: "End-of-day reflection", defaultTime: "21:45", defaultText: "Review today's plan" },
  { value: "weekly_review", label: "Weekly planner review", defaultTime: "19:00", defaultText: "Weekly summary is ready" },
];

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Fixed-order categorical slots (see globals.css --series-N). Colour follows the entity, never rank. */
export const SERIES = {
  1: "var(--series-1)",
  2: "var(--series-2)",
  3: "var(--series-3)",
  4: "var(--series-4)",
  5: "var(--series-5)",
  6: "var(--series-6)",
  7: "var(--series-7)",
  8: "var(--series-8)",
} as const;

export const SESSION_TYPE_COLOR: Record<SessionType, string> = {
  orgasm: SERIES[1],
  gooning: SERIES[2],
  other: SERIES[3],
};

// ---------------------------------------------------------------------------
// Goal modes (section 19.1). None is forced; the mode only changes wording,
// which goal templates are suggested, and what the AI assistant is told.
// ---------------------------------------------------------------------------
export const GOAL_MODES: { value: GoalMode; label: string; description: string }[] = [
  { value: "track_only", label: "Track without a consumption target", description: "Record and understand, without any limit." },
  { value: "reduce_gradually", label: "Reduce consumption gradually", description: "Lower weekly time step by step, at a pace you choose." },
  { value: "controlled_limit", label: "Maintain a personal time limit", description: "Controlled consumption within limits you set." },
  { value: "non_consumption_days", label: "Establish non-consumption days", description: "Chosen days without consumption." },
  { value: "temporary_break", label: "Take a temporary break", description: "A break for a period you decide." },
  { value: "abstinence", label: "Work toward abstinence", description: "No consumption as the long-term aim." },
];
export const GOAL_MODE_LABEL = Object.fromEntries(GOAL_MODES.map((m) => [m.value, m.label])) as Record<GoalMode, string>;

// ---------------------------------------------------------------------------
// Planner
// ---------------------------------------------------------------------------
export const CATEGORY_GROUPS: { value: CategoryGroup; label: string; color: string; protectedByDefault: boolean }[] = [
  { value: "education", label: "Education", color: "#2a78d6", protectedByDefault: true },
  { value: "work", label: "Work", color: "#6250d6", protectedByDefault: true },
  { value: "health", label: "Health and fitness", color: "#008300", protectedByDefault: false },
  { value: "sleep", label: "Sleep", color: "#64748b", protectedByDefault: true },
  { value: "development", label: "Personal development", color: "#1baf7a", protectedByDefault: false },
  { value: "responsibilities", label: "Personal responsibilities", color: "#eda100", protectedByDefault: false },
  { value: "social", label: "Social life", color: "#e87ba4", protectedByDefault: true },
  { value: "femdom", label: "Femdom consumption", color: "#eb6834", protectedByDefault: false },
  { value: "free_time", label: "Free time", color: "#8b95a7", protectedByDefault: false },
  { value: "other", label: "Other", color: "#737373", protectedByDefault: false },
];
export const CATEGORY_GROUP_LABEL = Object.fromEntries(CATEGORY_GROUPS.map((g) => [g.value, g.label])) as Record<CategoryGroup, string>;
export const CATEGORY_GROUP_COLOR = Object.fromEntries(CATEGORY_GROUPS.map((g) => [g.value, g.color])) as Record<CategoryGroup, string>;

/** Swatches offered when colour-coding a category: the validated categorical palette plus neutrals. */
export const CATEGORY_SWATCHES = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948", "#64748b", "#8b95a7", "#737373", "#0d366b"];

/** Starting categories from sections 16.2 and 17.1. All editable, renamable and deletable. */
export const DEFAULT_CATEGORIES: { name: string; group_key: CategoryGroup; weekly_target_minutes?: number }[] = [
  { name: "University classes", group_key: "education" },
  { name: "University coursework", group_key: "education" },
  { name: "Assignments and projects", group_key: "education" },
  { name: "Exams and preparation", group_key: "education" },
  { name: "Work shift", group_key: "work" },
  { name: "Travel and preparation", group_key: "work" },
  { name: "Gym", group_key: "health" },
  { name: "Football", group_key: "health" },
  { name: "Walking and recovery", group_key: "health" },
  { name: "Sleep", group_key: "sleep" },
  { name: "Cybersecurity", group_key: "development" },
  { name: "Python and programming", group_key: "development" },
  { name: "Dutch", group_key: "development" },
  { name: "English", group_key: "development" },
  { name: "Forex education", group_key: "development" },
  { name: "Driving lessons", group_key: "development" },
  { name: "Reading", group_key: "development" },
  { name: "Cooking and eating", group_key: "responsibilities" },
  { name: "Household tasks", group_key: "responsibilities" },
  { name: "Shopping and administration", group_key: "responsibilities" },
  { name: "Friends and family", group_key: "social" },
  { name: "Appointments", group_key: "social" },
  { name: "Planned session (optional)", group_key: "femdom" },
  { name: "Post-session reflection", group_key: "femdom" },
  { name: "Planned non-consumption time", group_key: "femdom" },
  { name: "Relaxation and entertainment", group_key: "free_time" },
  { name: "Unstructured free time", group_key: "free_time" },
];

/** Groups counted as "study" in summaries (education plus learning goals such as languages). */
export const STUDY_GROUPS: CategoryGroup[] = ["education", "development"];

export const ACTIVITY_STATUSES: { value: ActivityStatus; label: string }[] = [
  { value: "planned", label: "Planned" },
  { value: "in_progress", label: "In progress" },
  { value: "completed", label: "Completed" },
  { value: "partial", label: "Partially completed" },
  { value: "skipped", label: "Skipped" },
  { value: "rescheduled", label: "Rescheduled" },
];
export const ACTIVITY_STATUS_LABEL = Object.fromEntries(ACTIVITY_STATUSES.map((s) => [s.value, s.label])) as Record<ActivityStatus, string>;

export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
  { value: "critical", label: "Critical" },
];

export const DEVIATION_REASONS: { value: DeviationReason; label: string; help: string }[] = [
  { value: "unavoidable", label: "Unavoidable change", help: "Illness, a cancelled class, a changed shift. Not counted against adherence." },
  { value: "consumption", label: "Displaced by consumption", help: "Time went to femdom consumption instead." },
  { value: "choice", label: "My own choice", help: "A deliberate change of plan." },
  { value: "other", label: "Other", help: "" },
];
export const DEVIATION_LABEL = Object.fromEntries(DEVIATION_REASONS.map((d) => [d.value, d.label])) as Record<DeviationReason, string>;

export const ACTIVITY_KINDS: { value: ActivityKind; label: string }[] = [
  { value: "regular", label: "Regular activity" },
  { value: "femdom_planned", label: "Planned femdom session (optional)" },
  { value: "femdom_reflection", label: "Post-session reflection" },
  { value: "non_consumption", label: "Planned non-consumption time" },
];

export const RECURRENCE_TYPES: { value: RecurrenceType | "once"; label: string }[] = [
  { value: "once", label: "One-time" },
  { value: "daily", label: "Every day" },
  { value: "weekdays", label: "Weekdays (Mon–Fri)" },
  { value: "weekends", label: "Weekends (Sat–Sun)" },
  { value: "weekly", label: "Specific weekdays" },
  { value: "interval", label: "Every N days" },
];

/**
 * Editable starting routine from section 17. Shown in the routine set-up, where every
 * row can be changed or left out before anything is created. Not assumed to be current.
 */
export const ROUTINE_TEMPLATE: { key: string; title: string; category: string; recurrence: RecurrenceType; weekdays?: number[]; start: string; end: string; priority: Priority; note?: string }[] = [
  { key: "sleep", title: "Sleep", category: "Sleep", recurrence: "daily", start: "23:00", end: "06:00", priority: "critical", note: "Protected. Target wake-up 06:00, 6–8 hours." },
  { key: "university", title: "University", category: "University classes", recurrence: "weekdays", start: "09:00", end: "15:00", priority: "high" },
  { key: "travel", title: "Travel to university", category: "Travel and preparation", recurrence: "weekdays", start: "08:15", end: "08:50", priority: "normal" },
  { key: "work", title: "Work shift", category: "Work shift", recurrence: "weekly", weekdays: [5], start: "09:00", end: "18:00", priority: "high" },
  { key: "gym", title: "Gym", category: "Gym", recurrence: "weekly", weekdays: [0, 1, 2, 3, 4], start: "17:00", end: "18:15", priority: "normal" },
  { key: "football", title: "Football", category: "Football", recurrence: "weekly", weekdays: [6], start: "11:00", end: "13:00", priority: "normal" },
  { key: "study", title: "Individual study", category: "University coursework", recurrence: "weekdays", start: "15:30", end: "17:00", priority: "high", note: "Focus is strongest 10:00–14:00." },
  { key: "cyber", title: "Cybersecurity", category: "Cybersecurity", recurrence: "weekly", weekdays: [0, 2, 4], start: "19:00", end: "20:30", priority: "normal" },
  { key: "dutch", title: "Dutch", category: "Dutch", recurrence: "weekly", weekdays: [1, 3], start: "19:00", end: "20:00", priority: "normal" },
  { key: "dinner", title: "Cooking and dinner", category: "Cooking and eating", recurrence: "daily", start: "18:15", end: "19:00", priority: "normal" },
  { key: "household", title: "Household tasks", category: "Household tasks", recurrence: "weekly", weekdays: [2, 6], start: "14:00", end: "16:00", priority: "normal", note: "About 8 hours per week in total." },
  { key: "free", title: "Free time", category: "Unstructured free time", recurrence: "daily", start: "21:00", end: "22:30", priority: "low", note: "Buffer and unstructured time." },
];

/** Initial weekly targets from section 17 (minutes). */
export const DEFAULT_WEEKLY_TARGETS = { study: 40 * 60, work: 15 * 60, household: 8 * 60 };

/** Alternative-activity ideas for the urge delay tool; the user's own categories are offered first. */
export const ALTERNATIVE_ACTIVITIES = [
  "Go for a 15-minute walk",
  "Do a short workout or stretching",
  "Call or message a friend or family member",
  "Study for 25 minutes (one focused block)",
  "Practise Dutch or English for 15 minutes",
  "Tidy one area of the room",
  "Take a shower",
  "Leave the computer and change rooms",
  "Read a few pages",
  "Prepare tomorrow's plan",
];
