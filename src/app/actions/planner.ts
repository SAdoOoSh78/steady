// Routine planner: activities, recurring series, categories, reflections and preferences.
// Every call re-validates its input and runs as the signed-in user (Row Level Security applies).

import { z } from "zod";
import { refreshData } from "@/lib/refresh";
import { getCategories, getContext, getRules, getUser } from "@/lib/data";
import { addDays, dateOfTimestamp, todayIn, type ISODate } from "@/lib/dates";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { occurrenceDates, occurrenceTimes, fromWall } from "@/lib/planner/recurrence";
import { ROUTINE_TEMPLATE } from "@/lib/domain";
import type { Activity, RecurringRule } from "@/lib/types";
import {
  activitySchema, categorySchema, cleanText, dailyReflectionSchema, preferencesSchema, ruleSchema, weeklyReflectionSchema,
  type ActivityInput, type CategoryInput, type DailyReflectionInput, type PreferencesInput, type RuleInput, type WeeklyReflectionInput,
} from "@/lib/validation";

const uuid = z.uuid();
/** Occurrences are never created further ahead than this. */
const HORIZON_DAYS = 120;

function oops(error: { message: string; code?: string } | null) {
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// Occurrences of recurring rules
// ---------------------------------------------------------------------------

/**
 * Makes sure every enabled rule has an activity row for each of its dates in [from, to].
 * Existing occurrences (including hidden ones and exceptions) are never touched.
 * Returns the number of rows created.
 */
export async function ensureOccurrences(from: ISODate, to: ISODate): Promise<number> {
  const { supabase, tz } = await getContext();
  const limit = addDays(todayIn(tz), HORIZON_DAYS);
  const end = to < limit ? to : limit;
  if (from > end) return 0;
  const rules = (await getRules()).filter((r) => r.enabled);
  if (!rules.length) return 0;

  const wanted: { rule: RecurringRule; date: ISODate }[] = [];
  for (const r of rules) for (const d of occurrenceDates(r, from, end)) wanted.push({ rule: r, date: d });
  if (!wanted.length) return 0;

  const existing = await supabase
    .from("st_activities")
    .select("recurrence_rule_id, occurrence_date")
    .in("recurrence_rule_id", rules.map((r) => r.id))
    .gte("occurrence_date", from)
    .lte("occurrence_date", end);
  oops(existing.error);
  const have = new Set((existing.data ?? []).map((e) => `${e.recurrence_rule_id}|${e.occurrence_date}`));
  const rows = wanted
    .filter((w) => !have.has(`${w.rule.id}|${w.date}`))
    .map(({ rule, date }) => {
      const t = occurrenceTimes(rule, date);
      return {
        title: rule.title,
        category_id: rule.category_id,
        kind: rule.kind,
        start_datetime: t.start,
        end_datetime: t.end,
        priority: rule.priority,
        description: rule.description,
        max_duration: rule.max_duration,
        reminders: rule.reminders ?? {},
        recurrence_rule_id: rule.id,
        occurrence_date: date,
      };
    });
  if (!rows.length) return 0;
  // Another tab may have created some of them a moment ago: insert one by one on conflict.
  const { error } = await supabase.from("st_activities").insert(rows);
  if (error?.code === "23505") {
    for (const r of rows) {
      const one = await supabase.from("st_activities").insert(r);
      if (one.error && one.error.code !== "23505") oops(one.error);
    }
  } else oops(error);
  return rows.length;
}

/** Deletes not-yet-started, untouched occurrences of a rule from `fromIso` on, so they can be regenerated. */
async function clearFutureOccurrences(ruleId: string, fromIso: string) {
  const { supabase } = await getUser();
  const { error } = await supabase
    .from("st_activities")
    .delete()
    .eq("recurrence_rule_id", ruleId)
    .eq("is_exception", false)
    .eq("hidden", false)
    .eq("status", "planned")
    .is("related_session_id", null)
    .gte("start_datetime", fromIso);
  oops(error);
}

// ---------------------------------------------------------------------------
// Activities
// ---------------------------------------------------------------------------

function activityRow(v: ActivityInput, tz: string) {
  return {
    title: v.title.trim(),
    category_id: v.category_id,
    kind: v.kind,
    start_datetime: fromWall(v.start_local, tz),
    end_datetime: fromWall(v.end_local, tz),
    priority: v.priority,
    status: v.status,
    actual_duration: v.status === "completed" || v.status === "partial" ? v.actual_duration : null,
    deviation_reason: v.status === "partial" || v.status === "skipped" ? v.deviation_reason : null,
    description: cleanText(v.description),
    notes: cleanText(v.notes),
    max_duration: v.kind === "femdom_planned" ? v.max_duration : null,
    reminders: v.kind === "femdom_planned" ? v.reminders : {},
    unplanned: v.unplanned,
  };
}

export async function saveActivity(id: string | null, input: ActivityInput): Promise<ActionResult<{ id: string }>> {
  try {
    const v = activitySchema.parse(input);
    const { supabase, tz } = await getContext();
    const row = activityRow(v, tz);
    const res = id
      ? await supabase.from("st_activities").update({ ...row, is_exception: true }).eq("id", uuid.parse(id)).select("id, recurrence_rule_id").single()
      : await supabase.from("st_activities").insert(row).select("id").single();
    oops(res.error);
    // A one-off activity is never an "exception"; only series occurrences are.
    if (id && !(res.data as { recurrence_rule_id?: string | null }).recurrence_rule_id) {
      await supabase.from("st_activities").update({ is_exception: false }).eq("id", id);
    }
    refreshData();
    return ok({ id: res.data!.id as string });
  } catch (e) {
    return fail(e);
  }
}

/** Drag, drop and resize. Times are UTC ISO strings. */
export async function moveActivity(id: string, startIso: string, endIso: string): Promise<ActionResult<undefined>> {
  try {
    const s = z.iso.datetime({ offset: true }).parse(startIso);
    const e = z.iso.datetime({ offset: true }).parse(endIso);
    if (e <= s) throw new Error("End must be after start");
    if (new Date(e).getTime() - new Date(s).getTime() > 86_400_000) throw new Error("An activity can last at most 24 hours");
    const { supabase } = await getUser();
    const cur = await supabase.from("st_activities").select("recurrence_rule_id").eq("id", uuid.parse(id)).single();
    oops(cur.error);
    const { error } = await supabase
      .from("st_activities")
      .update({ start_datetime: s, end_datetime: e, ...(cur.data!.recurrence_rule_id ? { is_exception: true } : {}) })
      .eq("id", id);
    oops(error);
    refreshData();
    return ok(undefined);
  } catch (err) {
    return fail(err);
  }
}

const statusSchema = z.object({
  status: z.enum(["planned", "in_progress", "completed", "partial", "skipped", "rescheduled"]),
  actual_duration: z.number().int().min(0).max(1440).nullable(),
  deviation_reason: z.enum(["unavoidable", "consumption", "choice", "other"]).nullable(),
});

export async function setActivityStatus(id: string, input: z.infer<typeof statusSchema>): Promise<ActionResult<undefined>> {
  try {
    const v = statusSchema.parse(input);
    if (v.status === "partial" && v.actual_duration == null) throw new Error("Enter how long it actually took");
    const { supabase } = await getUser();
    const { error } = await supabase
      .from("st_activities")
      .update({
        status: v.status,
        actual_duration: v.status === "completed" || v.status === "partial" ? v.actual_duration : null,
        deviation_reason: v.status === "partial" || v.status === "skipped" ? v.deviation_reason : null,
      })
      .eq("id", uuid.parse(id));
    oops(error);
    refreshData();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

/** Deletes a one-off activity. An occurrence of a series is hidden instead, so it is not re-created. */
export async function deleteActivity(id: string): Promise<ActionResult<undefined>> {
  try {
    const { supabase } = await getUser();
    const cur = await supabase.from("st_activities").select("recurrence_rule_id").eq("id", uuid.parse(id)).single();
    oops(cur.error);
    const { error } = cur.data!.recurrence_rule_id
      ? await supabase.from("st_activities").update({ hidden: true, is_exception: true }).eq("id", id)
      : await supabase.from("st_activities").delete().eq("id", id);
    oops(error);
    refreshData();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

/** Undo: puts an activity back exactly as it was (re-creating it if it was deleted). */
export async function restoreActivity(snapshot: Activity): Promise<ActionResult<undefined>> {
  try {
    const { supabase } = await getUser();
    const { planned_duration: _p, created_at: _c, updated_at: _u, ...row } = snapshot;
    void _p; void _c; void _u;
    const { error } = await supabase.from("st_activities").upsert({ ...row, id: uuid.parse(row.id) }, { onConflict: "id" });
    oops(error);
    refreshData();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

/**
 * Copies one activity to another time (same duration). The copy is a one-off activity.
 * With `reschedule`, the original is marked "rescheduled" and the copy remembers where it came from.
 */
export async function duplicateActivity(id: string, startIso: string, reschedule = false): Promise<ActionResult<{ id: string }>> {
  try {
    const s = z.iso.datetime({ offset: true }).parse(startIso);
    const { supabase } = await getUser();
    const cur = await supabase.from("st_activities").select("*").eq("id", uuid.parse(id)).single();
    oops(cur.error);
    const a = cur.data as Activity;
    const len = new Date(a.end_datetime).getTime() - new Date(a.start_datetime).getTime();
    const res = await supabase
      .from("st_activities")
      .insert({
        title: a.title, category_id: a.category_id, kind: a.kind, priority: a.priority, description: a.description,
        max_duration: a.max_duration, reminders: a.reminders,
        start_datetime: s, end_datetime: new Date(new Date(s).getTime() + len).toISOString(),
        rescheduled_from: reschedule ? a.id : null,
      })
      .select("id")
      .single();
    oops(res.error);
    if (reschedule) oops((await supabase.from("st_activities").update({ status: "rescheduled", ...(a.recurrence_rule_id ? { is_exception: true } : {}) }).eq("id", a.id)).error);
    refreshData();
    return ok({ id: res.data!.id as string });
  } catch (e) {
    return fail(e);
  }
}

/** Copies every visible activity of one day to another day as one-off activities (statuses reset). */
export async function copyDay(fromDate: ISODate, toDate: ISODate): Promise<ActionResult<{ copied: number }>> {
  try {
    const { supabase, tz } = await getContext();
    const fromStart = fromWall(`${fromDate}T00:00`, tz);
    const fromEnd = fromWall(`${addDays(fromDate, 1)}T00:00`, tz);
    const res = await supabase.from("st_activities").select("*").gte("start_datetime", fromStart).lt("start_datetime", fromEnd).eq("hidden", false);
    oops(res.error);
    const shift = new Date(fromWall(`${toDate}T00:00`, tz)).getTime() - new Date(fromStart).getTime();
    const rows = (res.data as Activity[])
      .filter((a) => !a.unplanned)
      .map((a) => ({
        title: a.title, category_id: a.category_id, kind: a.kind, priority: a.priority, description: a.description,
        max_duration: a.max_duration, reminders: a.reminders,
        start_datetime: new Date(new Date(a.start_datetime).getTime() + shift).toISOString(),
        end_datetime: new Date(new Date(a.end_datetime).getTime() + shift).toISOString(),
      }));
    if (rows.length) oops((await supabase.from("st_activities").insert(rows)).error);
    refreshData();
    return ok({ copied: rows.length });
  } catch (e) {
    return fail(e);
  }
}

/** Links a planned session to the session record that was actually recorded (no duplicate data). */
export async function linkSessionToActivity(activityId: string, sessionId: string): Promise<ActionResult<undefined>> {
  try {
    const { supabase } = await getUser();
    const s = await supabase.from("st_sessions").select("duration_minutes").eq("id", uuid.parse(sessionId)).single();
    oops(s.error);
    const { error } = await supabase
      .from("st_activities")
      .update({ related_session_id: sessionId, status: "completed", actual_duration: Math.min(1440, s.data!.duration_minutes as number) })
      .eq("id", uuid.parse(activityId));
    oops(error);
    refreshData();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

// ---------------------------------------------------------------------------
// Recurring rules
// ---------------------------------------------------------------------------

function ruleRow(v: RuleInput, tz: string) {
  return {
    recurrence_type: v.recurrence_type,
    weekdays: v.recurrence_type === "weekly" ? [...new Set(v.weekdays)].sort() : [],
    start_date: v.start_date,
    end_date: v.end_date,
    interval: v.recurrence_type === "weekly" || v.recurrence_type === "interval" ? v.interval : 1,
    timezone: tz,
    enabled: v.enabled,
    title: v.title.trim(),
    category_id: v.category_id,
    kind: v.kind,
    start_time: v.start_time,
    end_time: v.end_time,
    priority: v.priority,
    description: cleanText(v.description),
    max_duration: v.kind === "femdom_planned" ? v.max_duration : null,
    reminders: v.kind === "femdom_planned" ? v.reminders : {},
    exception_dates: [...new Set(v.exception_dates)].sort(),
  };
}

/**
 * Creates or edits a series.
 * scope "all": future untouched occurrences are regenerated from the new rule.
 * scope "following": the series is split at `fromDate`; earlier dates keep the old rule.
 */
export async function saveRule(
  id: string | null,
  input: RuleInput,
  opts: { scope?: "all" | "following"; fromDate?: ISODate } = {},
): Promise<ActionResult<{ id: string }>> {
  try {
    const v = ruleSchema.parse(input);
    const { supabase, tz } = await getContext();
    const row = ruleRow(v, tz);
    const nowIso = new Date().toISOString();
    let ruleId: string;
    if (!id) {
      const res = await supabase.from("st_recurring_rules").insert(row).select("id").single();
      oops(res.error);
      ruleId = res.data!.id as string;
    } else if (opts.scope === "following" && opts.fromDate) {
      const from = opts.fromDate;
      const old = await supabase.from("st_recurring_rules").select("start_date").eq("id", uuid.parse(id)).single();
      oops(old.error);
      if (from <= (old.data!.start_date as string)) {
        oops((await supabase.from("st_recurring_rules").update(row).eq("id", id)).error);
        await clearFutureOccurrences(id, nowIso);
        ruleId = id;
      } else {
        oops((await supabase.from("st_recurring_rules").update({ end_date: addDays(from, -1) }).eq("id", id)).error);
        await clearFutureOccurrences(id, fromWall(`${from}T00:00`, tz));
        const res = await supabase.from("st_recurring_rules").insert({ ...row, start_date: from }).select("id").single();
        oops(res.error);
        ruleId = res.data!.id as string;
      }
    } else {
      oops((await supabase.from("st_recurring_rules").update(row).eq("id", uuid.parse(id))).error);
      await clearFutureOccurrences(id, nowIso);
      ruleId = id;
    }
    refreshData();
    return ok({ id: ruleId });
  } catch (e) {
    return fail(e);
  }
}

export async function setRuleEnabled(id: string, enabled: boolean): Promise<ActionResult<undefined>> {
  try {
    const { supabase } = await getUser();
    oops((await supabase.from("st_recurring_rules").update({ enabled: z.boolean().parse(enabled) }).eq("id", uuid.parse(id))).error);
    if (!enabled) await clearFutureOccurrences(id, new Date().toISOString());
    refreshData();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

/** Deletes a series. Future untouched occurrences go with it; past ones stay as history (unlinked). */
export async function deleteRule(id: string): Promise<ActionResult<undefined>> {
  try {
    const { supabase } = await getUser();
    await clearFutureOccurrences(uuid.parse(id), new Date().toISOString());
    oops((await supabase.from("st_recurring_rules").delete().eq("id", id)).error);
    refreshData();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

/** Holiday or unusual day: skips the series on that date and hides an already-created occurrence. */
export async function addRuleException(id: string, date: ISODate): Promise<ActionResult<undefined>> {
  try {
    const { supabase } = await getUser();
    const cur = await supabase.from("st_recurring_rules").select("exception_dates").eq("id", uuid.parse(id)).single();
    oops(cur.error);
    const dates = [...new Set([...(cur.data!.exception_dates as string[]), date])].sort();
    oops((await supabase.from("st_recurring_rules").update({ exception_dates: dates }).eq("id", id)).error);
    oops((await supabase.from("st_activities").update({ hidden: true, is_exception: true }).eq("recurrence_rule_id", id).eq("occurrence_date", date).eq("status", "planned")).error);
    refreshData();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

/** Skips every planned activity on a date (e.g. a holiday), with the reason "unavoidable". */
export async function skipDay(date: ISODate): Promise<ActionResult<{ skipped: number }>> {
  try {
    const { supabase, tz } = await getContext();
    const res = await supabase
      .from("st_activities")
      .update({ status: "skipped", deviation_reason: "unavoidable" })
      .gte("start_datetime", fromWall(`${date}T00:00`, tz))
      .lt("start_datetime", fromWall(`${addDays(date, 1)}T00:00`, tz))
      .eq("status", "planned")
      .eq("kind", "regular")
      .select("id");
    oops(res.error);
    refreshData();
    return ok({ skipped: res.data?.length ?? 0 });
  } catch (e) {
    return fail(e);
  }
}

/** Turns a one-off activity into a weekly series starting on its own date. */
export async function makeWeekly(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    const { supabase, tz } = await getContext();
    const cur = await supabase.from("st_activities").select("*").eq("id", uuid.parse(id)).single();
    oops(cur.error);
    const a = cur.data as Activity;
    if (a.recurrence_rule_id) throw new Error("This activity is already part of a series.");
    const date = dateOfTimestamp(a.start_datetime, tz);
    const wd = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
    const startLocal = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const res = await saveRule(null, {
      recurrence_type: "weekly", weekdays: [wd], start_date: date, end_date: null, interval: 1, enabled: true,
      title: a.title, category_id: a.category_id, kind: a.kind,
      start_time: startLocal.format(new Date(a.start_datetime)), end_time: startLocal.format(new Date(a.end_datetime)),
      priority: a.priority, description: a.description, max_duration: a.max_duration, reminders: a.reminders ?? {}, exception_dates: [],
    });
    if (!res.ok) throw new Error(res.error);
    // The existing activity becomes this week's occurrence.
    oops((await supabase.from("st_activities").update({ recurrence_rule_id: res.data.id, occurrence_date: date }).eq("id", id)).error);
    refreshData();
    return res;
  } catch (e) {
    return fail(e);
  }
}

/** Creates the chosen rows of the section 17 starting routine as recurring series. */
export async function applyRoutineSetup(rows: { key: string; title: string; categoryName: string; recurrence: RuleInput["recurrence_type"]; weekdays: number[]; start: string; end: string; priority: RuleInput["priority"] }[], startDate: ISODate): Promise<ActionResult<{ created: number }>> {
  try {
    const known = new Set(ROUTINE_TEMPLATE.map((r) => r.key));
    const cats = await getCategories();
    let created = 0;
    for (const r of rows) {
      if (!known.has(r.key) && !r.key.startsWith("custom")) continue;
      const cat = cats.find((c) => c.name === r.categoryName) ?? null;
      const res = await saveRule(null, {
        recurrence_type: r.recurrence, weekdays: r.weekdays, start_date: startDate, end_date: null, interval: 1, enabled: true,
        title: r.title, category_id: cat?.id ?? null, kind: "regular", start_time: r.start, end_time: r.end,
        priority: r.priority, description: null, max_duration: null, reminders: {}, exception_dates: [],
      });
      if (!res.ok) throw new Error(`${r.title}: ${res.error}`);
      created++;
    }
    await savePreferences({ routine_setup_done: true });
    refreshData();
    return ok({ created });
  } catch (e) {
    return fail(e);
  }
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export async function saveCategory(id: string | null, input: CategoryInput): Promise<ActionResult<{ id: string }>> {
  try {
    const v = categorySchema.parse(input);
    const { supabase } = await getUser();
    const res = id
      ? await supabase.from("st_activity_categories").update(v).eq("id", uuid.parse(id)).select("id").single()
      : await supabase.from("st_activity_categories").insert(v).select("id").single();
    oops(res.error);
    refreshData();
    return ok({ id: res.data!.id as string });
  } catch (e) {
    return fail(e);
  }
}

/** Deletes a category. Its activities stay, uncategorised. */
export async function deleteCategory(id: string): Promise<ActionResult<undefined>> {
  try {
    const { supabase } = await getUser();
    oops((await supabase.from("st_activity_categories").delete().eq("id", uuid.parse(id))).error);
    refreshData();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

// ---------------------------------------------------------------------------
// Preferences and reflections
// ---------------------------------------------------------------------------

export async function savePreferences(input: PreferencesInput): Promise<ActionResult<undefined>> {
  try {
    const v = preferencesSchema.parse(input);
    const { supabase, user } = await getUser();
    oops((await supabase.from("st_user_preferences").upsert({ user_id: user.id, ...v }, { onConflict: "user_id" })).error);
    refreshData();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

export async function saveDailyReflection(input: DailyReflectionInput, snapshot: Record<string, unknown>): Promise<ActionResult<undefined>> {
  try {
    const v = dailyReflectionSchema.parse(input);
    const { supabase } = await getUser();
    const row = { ...v, went_well: cleanText(v.went_well), postponed: cleanText(v.postponed), change_tomorrow: cleanText(v.change_tomorrow), snapshot };
    oops((await supabase.from("st_daily_schedule_summaries").upsert(row, { onConflict: "user_id,summary_date" })).error);
    refreshData();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

export async function saveWeeklyReflection(input: WeeklyReflectionInput, snapshot: Record<string, unknown>): Promise<ActionResult<undefined>> {
  try {
    const v = weeklyReflectionSchema.parse(input);
    const { supabase } = await getUser();
    const row = { ...v, went_well: cleanText(v.went_well), challenges: cleanText(v.challenges), next_week_focus: cleanText(v.next_week_focus), snapshot };
    oops((await supabase.from("st_weekly_schedule_summaries").upsert(row, { onConflict: "user_id,week_start" })).error);
    refreshData();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}
