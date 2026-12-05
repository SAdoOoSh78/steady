// Labels and option lists shared by forms, charts and reports.

import type { GoalType, ReminderType, SessionType } from "./types";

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
