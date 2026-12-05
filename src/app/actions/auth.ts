"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { authSchema } from "@/lib/validation";
import { fail, type ActionResult } from "@/lib/action-result";

export async function signIn(input: { email: string; password: string }): Promise<ActionResult<undefined>> {
  try {
    const v = authSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword(v);
    // Same message for unknown email and wrong password, so accounts cannot be probed.
    if (error) return { ok: false, error: error.message.includes("confirm") ? "Please confirm your email address first." : "Email or password is incorrect." };
  } catch (e) {
    return fail(e);
  }
  redirect("/dashboard");
}

export async function signUp(input: { email: string; password: string }): Promise<ActionResult<{ needsConfirmation: boolean }>> {
  try {
    const v = authSchema.parse(input);
    const supabase = await createClient();
    const h = await headers();
    const origin = h.get("origin") ?? `https://${h.get("host")}`;
    const { data, error } = await supabase.auth.signUp({ ...v, options: { emailRedirectTo: `${origin}/auth/callback` } });
    if (error) return { ok: false, error: error.message };
    if (data.session) redirect("/welcome");
    return { ok: true, data: { needsConfirmation: true } };
  } catch (e) {
    return fail(e);
  }
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
