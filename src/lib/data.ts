// Server-side data access. Every read goes through the user's own Supabase session,
// so Row Level Security guarantees a user only ever receives their own rows.

import { cache } from "./memo";
import { redirect } from "./nav";
import { createClient } from "./supabase/server";
import { todayIn, type ISODate } from "./dates";
import { resolveSettings } from "./types";
import type {
  Activity, ActivityCategory, AiAnalysis, BaselineItem, ControlAssessment, DailyCheckin, DailyScheduleSummary, DependencyAssessment, EmotionalAssessment,
  FunctionalImpact, Goal, IdentityAssessment, IntrusiveThought, Profile, RecurringRule, Reminder, Screening, Session, SeverityAssessment, Template, TemplateKind,
  UrgeEvent, UserPreferences, WeeklyScheduleSummary,
} from "./types";
import { CATEGORY_GROUP_COLOR, CATEGORY_GROUPS, DEFAULT_CATEGORIES, DEFAULT_WEEKLY_TARGETS } from "./domain";

export class DataError extends Error {}

function check<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new DataError(`Could not load ${what}: ${res.error.message}`);
  return res.data as T;
}

/** The signed-in user, or a redirect to /login. Cached for the duration of one request. */
export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/login");
  return { supabase, user: data.user };
});

/** Profile row, created on first visit. */
export const getProfile = cache(async (): Promise<Profile> => {
  const { supabase, user } = await getUser();
  const res = await supabase.from("st_profiles").select("*").eq("id", user.id).maybeSingle();
  if (res.error) throw new DataError(`Could not load profile: ${res.error.message}`);
  if (res.data) return res.data as Profile;
  const created = await supabase.from("st_profiles").insert({ id: user.id }).select("*").single();
  return check(created, "profile") as Profile;
});

export const getContext = cache(async () => {
  const { supabase, user } = await getUser();
  const profile = await getProfile();
  const tz = profile.timezone || "UTC";
  return { supabase, user, profile, settings: resolveSettings(profile), tz, today: todayIn(tz) };
});

/** Redirects to onboarding until the user has completed it. */
export async function requireOnboarded() {
  const ctx = await getContext();
  if (!ctx.profile.onboarded_at) redirect("/welcome");
  return ctx;
}

// ---------------------------------------------------------------------------

function normaliseSession(row: Record<string, unknown>): Session {
  const o = row.outcome;
  return { ...(row as unknown as Session), outcome: Array.isArray(o) ? (o[0] ?? null) : ((o as Session["outcome"]) ?? null) };
}

export async function getSessions(opts: { from?: ISODate; to?: ISODate } = {}): Promise<Session[]> {
  const { supabase } = await getUser();
  let q = supabase.from("st_sessions").select("*, outcome:st_session_outcomes(*)");
  if (opts.from) q = q.gte("session_date", opts.from);
  if (opts.to) q = q.lte("session_date", opts.to);
  const rows = check(await q.order("session_date", { ascending: false }).order("start_time", { ascending: false }), "sessions");
  return (rows as Record<string, unknown>[]).map(normaliseSession);
}

export async function getSession(id: string): Promise<Session | null> {
  const { supabase } = await getUser();
  const res = await supabase.from("st_sessions").select("*, outcome:st_session_outcomes(*)").eq("id", id).maybeSingle();
  const row = check(res, "session");
  return row ? normaliseSession(row as Record<string, unknown>) : null;
}

export async function getCheckins(opts: { from?: ISODate; to?: ISODate } = {}): Promise<DailyCheckin[]> {
  const { supabase } = await getUser();
  let q = supabase.from("st_daily_checkins").select("*");
  if (opts.from) q = q.gte("checkin_date", opts.from);
  if (opts.to) q = q.lte("checkin_date", opts.to);
  return check(await q.order("checkin_date", { ascending: false }), "check-ins") as DailyCheckin[];
}

export async function getCheckin(date: ISODate): Promise<DailyCheckin | null> {
  const { supabase } = await getUser();
  return check(await supabase.from("st_daily_checkins").select("*").eq("checkin_date", date).maybeSingle(), "check-in") as DailyCheckin | null;
}

export async function getUrges(): Promise<UrgeEvent[]> {
  const { supabase } = await getUser();
  return check(await supabase.from("st_urge_events").select("*").order("occurred_at", { ascending: false }), "urges") as UrgeEvent[];
}

export async function getThoughts(): Promise<IntrusiveThought[]> {
  const { supabase } = await getUser();
  return check(await supabase.from("st_intrusive_thoughts").select("*").order("occurred_at", { ascending: false }), "thoughts") as IntrusiveThought[];
}

async function getAssessments<T>(table: string, what: string): Promise<T[]> {
  const { supabase } = await getUser();
  return check(
    await supabase.from(table).select("*").order("assessment_date", { ascending: false }).order("created_at", { ascending: false }),
    what,
  ) as T[];
}

export const getEmotional = () => getAssessments<EmotionalAssessment>("st_emotional_assessments", "emotional assessments");
export const getIdentity = () => getAssessments<IdentityAssessment>("st_identity_assessments", "identity assessments");
export const getDependency = () => getAssessments<DependencyAssessment>("st_dependency_assessments", "dependency assessments");
export const getControlAssessments = () => getAssessments<ControlAssessment>("st_control_assessments", "control assessments");
export const getFunctional = () => getAssessments<FunctionalImpact>("st_functional_impact", "functional impact assessments");

export async function getSeverity(): Promise<SeverityAssessment[]> {
  const { supabase } = await getUser();
  return check(await supabase.from("st_severity_assessments").select("*").order("created_at", { ascending: false }), "self-assessments") as SeverityAssessment[];
}

export async function getGoals(): Promise<Goal[]> {
  const { supabase } = await getUser();
  return check(await supabase.from("st_goals").select("*").order("active", { ascending: false }).order("created_at", { ascending: false }), "goals") as Goal[];
}

export async function getReminders(): Promise<Reminder[]> {
  const { supabase } = await getUser();
  return check(await supabase.from("st_reminders").select("*").order("reminder_time"), "reminders") as Reminder[];
}

export async function getBaseline(): Promise<BaselineItem[]> {
  const { supabase } = await getUser();
  return check(await supabase.from("st_baseline_items").select("*").order("category").order("sort_order"), "baseline") as BaselineItem[];
}

export async function getAiAnalyses(): Promise<AiAnalysis[]> {
  const { supabase } = await getUser();
  return check(await supabase.from("st_ai_analyses").select("*").order("created_at", { ascending: false }).limit(20), "AI analyses") as AiAnalysis[];
}

/** Earliest date with any record, for the "All time" range. */
export async function getEarliestDate(): Promise<ISODate | null> {
  const { supabase } = await getUser();
  const [s, c] = await Promise.all([
    supabase.from("st_sessions").select("session_date").order("session_date").limit(1).maybeSingle(),
    supabase.from("st_daily_checkins").select("checkin_date").order("checkin_date").limit(1).maybeSingle(),
  ]);
  const dates = [s.data?.session_date, c.data?.checkin_date].filter(Boolean) as string[];
  return dates.length ? dates.sort()[0] : null;
}

// ---------------------------------------------------------------------------
// Preferences, planner and templates
// ---------------------------------------------------------------------------

/** Preferences row, created with the section 17 defaults on first use. */
export const getPreferences = cache(async (): Promise<UserPreferences> => {
  const { supabase, user } = await getUser();
  const res = await supabase.from("st_user_preferences").select("*").eq("user_id", user.id).maybeSingle();
  if (res.error) throw new DataError(`Could not load preferences: ${res.error.message}`);
  if (res.data) return res.data as UserPreferences;
  const created = await supabase
    .from("st_user_preferences")
    .upsert({
      user_id: user.id,
      weekly_study_target_minutes: DEFAULT_WEEKLY_TARGETS.study,
      weekly_work_target_minutes: DEFAULT_WEEKLY_TARGETS.work,
      weekly_household_target_minutes: DEFAULT_WEEKLY_TARGETS.household,
    }, { onConflict: "user_id", ignoreDuplicates: false })
    .select("*")
    .single();
  return check(created, "preferences") as UserPreferences;
});

/** Activity categories; the editable defaults are created the first time the planner is used. */
export const getCategories = cache(async (): Promise<ActivityCategory[]> => {
  const { supabase } = await getUser();
  const rows = check(await supabase.from("st_activity_categories").select("*").order("sort_order").order("name"), "categories") as ActivityCategory[];
  if (rows.length) return rows;
  const protectedGroups = new Set(CATEGORY_GROUPS.filter((g) => g.protectedByDefault).map((g) => g.value));
  const seed = DEFAULT_CATEGORIES.map((c, i) => ({
    name: c.name,
    group_key: c.group_key,
    color: CATEGORY_GROUP_COLOR[c.group_key],
    weekly_target_minutes: c.weekly_target_minutes ?? null,
    protected: protectedGroups.has(c.group_key),
    sort_order: i * 10,
  }));
  const inserted = await supabase.from("st_activity_categories").insert(seed).select("*");
  return (check(inserted, "categories") as ActivityCategory[]).sort((a, b) => a.sort_order - b.sort_order);
});

export async function getRules(): Promise<RecurringRule[]> {
  const { supabase } = await getUser();
  return check(await supabase.from("st_recurring_rules").select("*").order("start_time"), "recurring activities") as RecurringRule[];
}

/** Activities that overlap [fromIso, toIso). Hidden occurrences are included so callers can skip them. */
export async function getActivities(opts: { fromIso?: string; toIso?: string } = {}): Promise<Activity[]> {
  const { supabase } = await getUser();
  let q = supabase.from("st_activities").select("*");
  if (opts.toIso) q = q.lt("start_datetime", opts.toIso);
  if (opts.fromIso) q = q.gt("end_datetime", opts.fromIso);
  return check(await q.order("start_datetime").limit(5000), "activities") as Activity[];
}

export async function getActivity(id: string): Promise<Activity | null> {
  const { supabase } = await getUser();
  return check(await supabase.from("st_activities").select("*").eq("id", id).maybeSingle(), "activity") as Activity | null;
}

export async function getDailySummaries(opts: { from?: ISODate; to?: ISODate } = {}): Promise<DailyScheduleSummary[]> {
  const { supabase } = await getUser();
  let q = supabase.from("st_daily_schedule_summaries").select("*");
  if (opts.from) q = q.gte("summary_date", opts.from);
  if (opts.to) q = q.lte("summary_date", opts.to);
  return check(await q.order("summary_date", { ascending: false }), "daily reflections") as DailyScheduleSummary[];
}

export async function getWeeklySummaries(): Promise<WeeklyScheduleSummary[]> {
  const { supabase } = await getUser();
  return check(await supabase.from("st_weekly_schedule_summaries").select("*").order("week_start", { ascending: false }), "weekly reflections") as WeeklyScheduleSummary[];
}

export async function getTemplates(kind?: TemplateKind): Promise<Template[]> {
  const { supabase } = await getUser();
  let q = supabase.from("st_templates").select("*");
  if (kind) q = q.eq("kind", kind);
  return check(await q.order("kind").order("sort_order").order("name"), "templates") as Template[];
}

/**
 * Screening results and professional assessments. Returns available=false when the
 * screening migration has not been applied yet, so pages can explain instead of failing.
 */
export async function getScreenings(): Promise<{ rows: Screening[]; available: boolean }> {
  const { supabase } = await getUser();
  const res = await supabase.from("st_screenings").select("*").order("completed_on", { ascending: false }).order("created_at", { ascending: false });
  if (res.error) {
    if (/st_screenings|schema cache|does not exist/i.test(res.error.message)) return { rows: [], available: false };
    throw new DataError(`Could not load screening results: ${res.error.message}`);
  }
  return { rows: (res.data ?? []) as Screening[], available: true };
}

/** Everything, for the full data export and reports. */
export async function getAllData() {
  const [sessions, checkins, urges, thoughts, emotional, identity, dependency, control, functional, severity, goals, reminders, baseline,
    preferences, categories, rules, activities, dailySummaries, weeklySummaries, templates] =
    await Promise.all([
      getSessions(), getCheckins(), getUrges(), getThoughts(), getEmotional(), getIdentity(), getDependency(),
      getControlAssessments(), getFunctional(), getSeverity(), getGoals(), getReminders(), getBaseline(),
      getPreferences(), getCategories(), getRules(), getActivities(), getDailySummaries(), getWeeklySummaries(), getTemplates(),
    ]);
  const screenings = (await getScreenings()).rows;
  return {
    sessions, checkins, urges, thoughts, emotional, identity, dependency, control, functional, severity, goals, reminders, baseline,
    preferences, categories, rules, activities, dailySummaries, weeklySummaries, templates, screenings,
  };
}
