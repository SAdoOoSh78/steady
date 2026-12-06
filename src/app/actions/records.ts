// Sessions, outcomes, daily check-ins, urge events and intrusive thoughts.
// Every action re-validates its input and runs as the signed-in user (RLS applies).

import { refreshData } from "@/lib/refresh";
import { z } from "zod";
import { getContext, getUser } from "@/lib/data";
import { isISODate, localDateTimeToUtc } from "@/lib/dates";
import type { Session } from "@/lib/types";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import {
  checkinSchema, cleanStrings, outcomeSchema, sessionSchema, thoughtSchema, urgeSchema,
  type CheckinInput, type OutcomeInput, type SessionInput, type ThoughtInput, type UrgeInput,
} from "@/lib/validation";

const uuid = z.uuid();

function refresh() {
  refreshData();
}

// ---------------------------------------------------------------------------
/**
 * Saves a session. When `activityId` is given (recording a planned session from the planner),
 * the planned block is linked to this record instead of duplicating the data.
 */
export async function saveSession(id: string | null, input: SessionInput, activityId?: string | null): Promise<ActionResult<{ id: string }>> {
  try {
    const v = cleanStrings(sessionSchema.parse(input));
    const row = { ...v, orgasm_count: v.orgasm ? v.orgasm_count : null, motivation_other: v.motivations.includes("other") ? v.motivation_other : null };
    const { supabase } = await getUser();
    const res = id
      ? await supabase.from("st_sessions").update(row).eq("id", uuid.parse(id)).select("id, duration_minutes").single()
      : await supabase.from("st_sessions").insert(row).select("id, duration_minutes").single();
    if (res.error) throw new Error(res.error.message);
    const sessionId = res.data.id as string;
    // Keep a linked planned block's actual duration in step with the recorded session.
    const link = activityId
      ? await supabase.from("st_activities").update({ related_session_id: sessionId, status: "completed", actual_duration: res.data.duration_minutes }).eq("id", uuid.parse(activityId))
      : await supabase.from("st_activities").update({ actual_duration: res.data.duration_minutes }).eq("related_session_id", sessionId);
    if (link.error) throw new Error(link.error.message);
    refresh();
    return ok({ id: sessionId });
  } catch (e) {
    return fail(e);
  }
}

export async function deleteSession(id: string): Promise<ActionResult<undefined>> {
  try {
    const { supabase } = await getUser();
    const { error } = await supabase.from("st_sessions").delete().eq("id", uuid.parse(id));
    if (error) throw new Error(error.message);
    refresh();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

/** Copies a session (without its questionnaire) to another date. */
export async function duplicateSession(id: string, date: string): Promise<ActionResult<{ id: string }>> {
  try {
    const { supabase, today } = await getContext();
    if (!isISODate(date) || date > today) throw new Error("Choose a date that is not in the future.");
    const { data, error } = await supabase.from("st_sessions").select("*").eq("id", uuid.parse(id)).single();
    if (error || !data) throw new Error(error?.message ?? "Session not found");
    const { id: _id, user_id: _u, created_at: _c, updated_at: _up, duration_minutes: _d, outcome: _o, ...copy } = data as Session;
    void _id; void _u; void _c; void _up; void _d; void _o;
    const res = await supabase.from("st_sessions").insert({ ...copy, session_date: date, limit_reflection: null }).select("id").single();
    if (res.error) throw new Error(res.error.message);
    refresh();
    return ok({ id: res.data.id as string });
  } catch (e) {
    return fail(e);
  }
}

/** Re-creates a deleted session (and its questionnaire) from a snapshot — used by Undo. */
export async function restoreSession(snapshot: Session): Promise<ActionResult<undefined>> {
  try {
    const { supabase } = await getUser();
    const { outcome, duration_minutes: _d, ...row } = snapshot;
    void _d;
    const { error } = await supabase.from("st_sessions").insert(row);
    if (error) throw new Error(error.message);
    if (outcome) {
      const r = await supabase.from("st_session_outcomes").insert(outcome);
      if (r.error) throw new Error(r.error.message);
    }
    refresh();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

export async function saveOutcome(sessionId: string, input: OutcomeInput): Promise<ActionResult<undefined>> {
  try {
    const v = outcomeSchema.parse(input);
    const { supabase } = await getUser();
    const sid = uuid.parse(sessionId);
    const { data: s, error: se } = await supabase.from("st_sessions").select("session_type").eq("id", sid).single();
    if (se) throw new Error("Session not found");
    // Only keep the type-specific items that belong to this session type.
    const row = {
      ...v,
      session_id: sid,
      relaxation: s.session_type === "orgasm" ? v.relaxation : null,
      sexual_incompleteness: s.session_type === "gooning" ? v.sexual_incompleteness : null,
      missing_fantasy_world: s.session_type === "gooning" ? v.missing_fantasy_world : null,
      want_more_stimulation: s.session_type === "gooning" ? v.want_more_stimulation : null,
    };
    const { error } = await supabase.from("st_session_outcomes").upsert(row, { onConflict: "session_id" });
    if (error) throw new Error(error.message);
    refresh();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

// ---------------------------------------------------------------------------
export async function saveCheckin(input: CheckinInput): Promise<ActionResult<undefined>> {
  try {
    const v = cleanStrings(checkinSchema.parse(input));
    const { supabase, today } = await getContext();
    if (v.checkin_date > today) throw new Error("A check-in cannot be in the future.");
    const { error } = await supabase.from("st_daily_checkins").upsert(v, { onConflict: "user_id,checkin_date" });
    if (error) throw new Error(error.message);
    refresh();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

export async function deleteCheckin(id: string): Promise<ActionResult<undefined>> {
  try {
    const { supabase } = await getUser();
    const { error } = await supabase.from("st_daily_checkins").delete().eq("id", uuid.parse(id));
    if (error) throw new Error(error.message);
    refresh();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

// ---------------------------------------------------------------------------
export async function saveUrge(id: string | null, input: UrgeInput): Promise<ActionResult<{ id: string }>> {
  try {
    const v = cleanStrings(urgeSchema.parse(input));
    const { supabase, tz } = await getContext();
    const { occurred_at_local, ...rest } = v;
    const row = { ...rest, occurred_at: localDateTimeToUtc(occurred_at_local, tz), trigger_other: v.trigger_categories.includes("other") ? v.trigger_other : null };
    const res = id
      ? await supabase.from("st_urge_events").update(row).eq("id", uuid.parse(id)).select("id").single()
      : await supabase.from("st_urge_events").insert(row).select("id").single();
    if (res.error) throw new Error(res.error.message);
    refresh();
    return ok({ id: res.data.id as string });
  } catch (e) {
    return fail(e);
  }
}

export async function saveThought(id: string | null, input: ThoughtInput): Promise<ActionResult<{ id: string }>> {
  try {
    const v = cleanStrings(thoughtSchema.parse(input));
    const { supabase, tz } = await getContext();
    const { occurred_at_local, ...rest } = v;
    const row = { ...rest, occurred_at: localDateTimeToUtc(occurred_at_local, tz) };
    const res = id
      ? await supabase.from("st_intrusive_thoughts").update(row).eq("id", uuid.parse(id)).select("id").single()
      : await supabase.from("st_intrusive_thoughts").insert(row).select("id").single();
    if (res.error) throw new Error(res.error.message);
    refresh();
    return ok({ id: res.data.id as string });
  } catch (e) {
    return fail(e);
  }
}

const DELETABLE = {
  urge: "st_urge_events",
  thought: "st_intrusive_thoughts",
  emotional: "st_emotional_assessments",
  identity: "st_identity_assessments",
  dependency: "st_dependency_assessments",
  functional: "st_functional_impact",
  control: "st_control_assessments",
  severity: "st_severity_assessments",
} as const;

/** Re-creates a deleted record from its snapshot — used by Undo. */
export async function restoreRecord(kind: keyof typeof DELETABLE, snapshot: Record<string, unknown>): Promise<ActionResult<undefined>> {
  try {
    const table = DELETABLE[kind];
    if (!table) throw new Error("Unknown record type");
    const { supabase } = await getUser();
    const { error } = await supabase.from(table).insert(snapshot);
    if (error) throw new Error(error.message);
    refresh();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

/** Deletes one of the user's own records (each delete is confirmed in the interface). */
export async function deleteRecord(kind: keyof typeof DELETABLE, id: string): Promise<ActionResult<undefined>> {
  try {
    const table = DELETABLE[kind];
    if (!table) throw new Error("Unknown record type");
    const { supabase } = await getUser();
    const { error } = await supabase.from(table).delete().eq("id", uuid.parse(id));
    if (error) throw new Error(error.message);
    refresh();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}
