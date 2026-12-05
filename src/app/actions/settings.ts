"use server";

// Profile, settings, onboarding, goals, reminders, baseline and data management.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getContext, getUser } from "@/lib/data";
import { DEFAULT_BASELINE } from "@/lib/baseline";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import {
  baselineItemSchema, cleanStrings, cleanText, goalSchema, reminderSchema, settingsSchema,
  type BaselineItemInput, type GoalInput, type ReminderInput, type SettingsInput,
} from "@/lib/validation";

const uuid = z.uuid();

function refresh() {
  revalidatePath("/", "layout");
}

export async function completeOnboarding(input: { timezone: string }): Promise<ActionResult<undefined>> {
  try {
    const tz = settingsSchema.shape.timezone.parse(input.timezone);
    const { supabase, user, profile } = await getContext();
    if (!profile.onboarded_at) {
      const existing = await supabase.from("st_baseline_items").select("id", { count: "exact", head: true });
      if (!existing.count) {
        const { error } = await supabase.from("st_baseline_items").insert(DEFAULT_BASELINE);
        if (error) throw new Error(error.message);
      }
      const { error } = await supabase.from("st_profiles").update({ timezone: tz, onboarded_at: new Date().toISOString() }).eq("id", user.id);
      if (error) throw new Error(error.message);
    }
    refresh();
  } catch (e) {
    return fail(e);
  }
  redirect("/dashboard");
}

export async function saveSettings(input: SettingsInput): Promise<ActionResult<undefined>> {
  try {
    const v = settingsSchema.parse(input);
    const { supabase, user, profile } = await getContext();
    const { timezone, preferred_theme, ...rest } = v;
    const { error } = await supabase
      .from("st_profiles")
      .update({ timezone, preferred_theme, settings_json: { ...profile.settings_json, ...rest } })
      .eq("id", user.id);
    if (error) throw new Error(error.message);
    if (rest.retentionDays) {
      const r = await supabase.rpc("st_apply_retention", { keep_days: rest.retentionDays });
      if (r.error) throw new Error(r.error.message);
    }
    refresh();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

export async function saveTheme(theme: "light" | "dark" | "system"): Promise<ActionResult<undefined>> {
  try {
    const t = z.enum(["light", "dark", "system"]).parse(theme);
    const { supabase, user } = await getUser();
    const { error } = await supabase.from("st_profiles").update({ preferred_theme: t }).eq("id", user.id);
    if (error) throw new Error(error.message);
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

// ---------------------------------------------------------------------------
export async function saveGoal(id: string | null, input: GoalInput): Promise<ActionResult<undefined>> {
  try {
    const v = goalSchema.parse(input);
    const row = { ...v, label: cleanText(v.label) };
    const { supabase } = await getUser();
    const { error } = id
      ? await supabase.from("st_goals").update(row).eq("id", uuid.parse(id))
      : await supabase.from("st_goals").insert(row);
    if (error) throw new Error(error.message);
    refresh();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

export async function setGoalActive(id: string, active: boolean): Promise<ActionResult<undefined>> {
  try {
    const { supabase } = await getUser();
    const { error } = await supabase.from("st_goals").update({ active: z.boolean().parse(active) }).eq("id", uuid.parse(id));
    if (error) throw new Error(error.message);
    refresh();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

export async function deleteGoal(id: string): Promise<ActionResult<undefined>> {
  try {
    const { supabase } = await getUser();
    const { error } = await supabase.from("st_goals").delete().eq("id", uuid.parse(id));
    if (error) throw new Error(error.message);
    refresh();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

// ---------------------------------------------------------------------------
export async function saveReminder(input: ReminderInput): Promise<ActionResult<undefined>> {
  try {
    const v = reminderSchema.parse(input);
    const { supabase } = await getUser();
    const { error } = await supabase.from("st_reminders").upsert({ ...v, label: cleanText(v.label) }, { onConflict: "user_id,reminder_type" });
    if (error) throw new Error(error.message);
    refresh();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

// ---------------------------------------------------------------------------
export async function saveBaselineItem(id: string | null, input: BaselineItemInput): Promise<ActionResult<undefined>> {
  try {
    const v = cleanStrings(baselineItemSchema.parse(input));
    const row = { ...v, value_text: v.value_text ?? "" };
    const { supabase } = await getUser();
    const { error } = id
      ? await supabase.from("st_baseline_items").update(row).eq("id", uuid.parse(id))
      : await supabase.from("st_baseline_items").insert(row);
    if (error) throw new Error(error.message);
    refresh();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

export async function deleteBaselineItem(id: string): Promise<ActionResult<undefined>> {
  try {
    const { supabase } = await getUser();
    const { error } = await supabase.from("st_baseline_items").delete().eq("id", uuid.parse(id));
    if (error) throw new Error(error.message);
    refresh();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

// ---------------------------------------------------------------------------
/** Permanently deletes every Steady record for this user, then signs out. */
export async function deleteAllMyData(confirmation: string): Promise<ActionResult<undefined>> {
  try {
    if (confirmation !== "DELETE") throw new Error('Type DELETE to confirm.');
    const { supabase } = await getUser();
    const { error } = await supabase.rpc("st_delete_all_my_data");
    if (error) throw new Error(error.message);
    await supabase.auth.signOut();
  } catch (e) {
    return fail(e);
  }
  redirect("/login");
}
