// Row types for the st_* tables (see supabase/migrations).

export type SessionType = "orgasm" | "gooning" | "other";

export interface Profile {
  id: string;
  created_at: string;
  updated_at: string;
  timezone: string;
  preferred_theme: "light" | "dark" | "system";
  settings_json: Partial<AppSettings>;
  onboarded_at: string | null;
}

export interface AppSettings {
  /** Days of data the self-assessment looks back over. */
  assessmentWindowDays: number;
  /** Minimum completed daily check-ins in the window before a level can be assigned or changed. */
  minCheckins: number;
  /** Minimum days with any record (session or check-in) in the window. */
  minObservedDays: number;
  /** Questionnaires older than this are not used for the self-assessment. */
  questionnaireMaxAgeDays: number;
  /** Minimum number of the 8 dimensions that must have data. */
  minDimensions: number;
  /** Minimum days between two level changes. */
  minDaysBetweenLevelChanges: number;
  /** Overall score must clear a band boundary by this many points to change level. */
  levelHysteresis: number;
  /** Daily consumption (minutes) that maps to a volume score of 100. */
  consumptionCeilingMinutes: number;
  /** Delete records older than this many days (null = keep everything). */
  retentionDays: number | null;
  /** Explicit consent to send aggregated statistics to the AI analysis service. */
  aiConsent: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  assessmentWindowDays: 28,
  minCheckins: 7,
  minObservedDays: 14,
  questionnaireMaxAgeDays: 45,
  minDimensions: 6,
  minDaysBetweenLevelChanges: 14,
  levelHysteresis: 3,
  consumptionCeilingMinutes: 240,
  retentionDays: null,
  aiConsent: false,
};

export function resolveSettings(p: Pick<Profile, "settings_json"> | null | undefined): AppSettings {
  return { ...DEFAULT_SETTINGS, ...(p?.settings_json ?? {}) };
}

export interface SessionOutcome {
  id: string;
  session_id: string;
  user_id: string;
  satisfaction: number;
  sexual_fulfilment: number;
  emotional_comfort: number;
  emptiness: number;
  loneliness: number;
  guilt: number;
  desire_to_return: number;
  desire_to_continue: number;
  relaxation: number | null;
  sexual_incompleteness: number | null;
  missing_fantasy_world: number | null;
  want_more_stimulation: number | null;
  created_at: string;
  updated_at: string;
}

export interface Session {
  id: string;
  user_id: string;
  session_date: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  session_type: SessionType;
  masturbation: boolean;
  orgasm: boolean;
  orgasm_count: number | null;
  urge_before: number | null;
  arousal_before: number | null;
  intended_duration: number | null;
  difficulty_stopping: number | null;
  lost_track_of_time: boolean;
  motivations: string[];
  motivation_other: string | null;
  planned: boolean | null;
  stop_attempts: number;
  postponed_stopping: boolean;
  cancelled_plans: boolean;
  sacrificed_sleep: boolean;
  postponed_study_work: boolean;
  broke_commitment: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
  outcome?: SessionOutcome | null;
}

export interface DailyCheckin {
  id: string;
  user_id: string;
  checkin_date: string;
  consumed: boolean;
  session_count: number;
  total_consumption_minutes: number;
  masturbated: boolean;
  orgasmed: boolean;
  gooned: boolean;
  urge_score: number | null;
  urge_enter_world: number | null;
  urge_difficulty_resisting: number | null;
  urge_emotional_comfort: number | null;
  urge_prolonged_immersion: number | null;
  thought_frequency: number | null;
  intrusive_thought_score: number | null;
  thought_redirect_difficulty: number | null;
  thought_next_session_minutes: number | null;
  thoughts_interrupted: boolean | null;
  happiness: number | null;
  sadness: number | null;
  loneliness: number | null;
  boredom: number | null;
  stress: number | null;
  anxiety: number | null;
  emotional_emptiness: number | null;
  satisfaction: number | null;
  motivation: number | null;
  bedtime: string | null;
  wake_time: string | null;
  sleep_duration: number | null;
  sleep_quality: number | null;
  consumption_delayed_bedtime: boolean | null;
  thoughts_affected_sleep: boolean | null;
  study_hours: number | null;
  work_hours: number | null;
  exercise_minutes: number | null;
  social_interaction_minutes: number | null;
  household_done: boolean | null;
  important_tasks_completed: number | null;
  tasks_postponed: number | null;
  interfered_commitments: boolean | null;
  functional_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface UrgeEvent {
  id: string;
  user_id: string;
  occurred_at: string;
  intensity: number;
  duration_minutes: number | null;
  trigger_categories: string[];
  trigger_other: string | null;
  emotional_state: string | null;
  resulted_in_consumption: boolean;
  resisted: boolean;
  redirected_attention: boolean;
  notes: string | null;
  created_at: string;
}

export interface IntrusiveThought {
  id: string;
  user_id: string;
  occurred_at: string;
  intensity: number;
  frequency: number | null;
  duration_minutes: number | null;
  context: string | null;
  concentration_interference: number | null;
  redirection_difficulty: number | null;
  led_to_urge: boolean;
  notes: string | null;
  created_at: string;
}

export type Answers = Record<string, number>;

export interface EmotionalAssessment {
  id: string;
  assessment_date: string;
  companionship_score: number;
  comfort_score: number;
  separation_score: number;
  emotional_attachment_score: number;
  answers_json: Answers;
  created_at: string;
}

export interface IdentityAssessment {
  id: string;
  assessment_date: string;
  identity_association_score: number;
  belonging_score: number;
  identity_loss_concern: number;
  identity_attachment_score: number;
  answers_json: Answers;
  created_at: string;
}

export interface DependencyAssessment {
  id: string;
  assessment_date: string;
  preoccupation_score: number;
  emotional_reliance_score: number;
  reward_comparison_score: number;
  perceived_need_score: number;
  answers_json: Answers;
  created_at: string;
}

export interface ControlAssessment {
  id: string;
  assessment_date: string;
  period_start: string;
  period_end: string;
  intended_duration_adherence: number | null;
  difficulty_stopping: number | null;
  unsuccessful_control_attempts: number;
  commitments_broken: number;
  control_score: number | null;
  answers_json: Record<string, unknown>;
  created_at: string;
}

export interface FunctionalImpact {
  id: string;
  assessment_date: string;
  education_impact: number | null;
  work_impact: number | null;
  sleep_impact: number | null;
  social_impact: number | null;
  personal_development_impact: number | null;
  overall_impact: number | null;
  answers_json: { answers: Answers; notApplicable: string[] };
  notes: string | null;
  created_at: string;
}

export interface SeverityAssessment {
  id: string;
  assessment_date: string;
  window_start: string;
  window_end: string;
  consumption_intensity: number | null;
  loss_of_control: number | null;
  sexual_preoccupation: number | null;
  emotional_attachment: number | null;
  identity_attachment: number | null;
  psychological_reliance: number | null;
  disengagement_difficulty: number | null;
  functional_impairment: number | null;
  overall_score: number | null;
  overall_monitoring_level: number | null;
  previous_level: number | null;
  level_change_reason: string;
  observations: string[];
  answers_json: Record<string, unknown>;
  created_at: string;
}

export type GoalType =
  | "max_session_minutes"
  | "max_daily_minutes"
  | "weekly_minutes"
  | "weekly_days"
  | "non_consumption_days"
  | "sleep_protection"
  | "protected_commitment";

export interface Goal {
  id: string;
  goal_type: GoalType;
  target_value: number | null;
  config: { weekdays?: number[]; alternate?: boolean; time?: string };
  label: string | null;
  start_date: string;
  end_date: string | null;
  active: boolean;
  created_at: string;
}

export type ReminderType = "daily_checkin" | "record_session" | "review_limit" | "protect_bedtime" | "weekly_assessment";

export interface Reminder {
  id: string;
  reminder_type: ReminderType;
  reminder_time: string;
  weekdays: number[];
  label: string | null;
  enabled: boolean;
}

export interface BaselineItem {
  id: string;
  category: "measurement" | "observation" | "attempt";
  label: string;
  value_text: string;
  value_min: number | null;
  value_max: number | null;
  unit: string | null;
  period_note: string | null;
  sort_order: number;
}

export interface AiAnalysis {
  id: string;
  question: string;
  period: string;
  response: string;
  model: string;
  created_at: string;
}
