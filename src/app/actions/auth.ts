import { goTo, withBase } from "@/lib/nav";
import { createClient } from "@/lib/supabase/server";
import { authSchema, emailOnlySchema, loginSchema, newPasswordSchema } from "@/lib/validation";
import { fail, type ActionResult } from "@/lib/action-result";

export async function signIn(input: { email: string; password: string }): Promise<ActionResult<undefined>> {
  try {
    const v = loginSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword(v);
    // Same message for unknown email and wrong password, so accounts cannot be probed.
    if (error) return { ok: false, error: error.message.includes("confirm") ? "Please confirm your email address first." : "Email or password is incorrect." };
  } catch (e) {
    return fail(e);
  }
  return goTo("/dashboard");
}

export async function signUp(input: { email: string; password: string }): Promise<ActionResult<{ needsConfirmation: boolean }>> {
  try {
    const v = authSchema.parse(input);
    const supabase = await createClient();
    const emailRedirectTo = `${window.location.origin}${withBase("/auth/callback")}`;
    const { data, error } = await supabase.auth.signUp({ ...v, options: { emailRedirectTo } });
    if (error) return { ok: false, error: error.message };
    // Supabase answers a repeated sign-up with a user that has no identities and sends no email.
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return { ok: false, error: "This email already has an account (it may be shared with your other apps on the same Supabase project). Sign in instead, or use “Forgot your password?” to set a new one." };
    }
    if (data.session) return goTo("/welcome");
    return { ok: true, data: { needsConfirmation: true } };
  } catch (e) {
    return fail(e);
  }
}

/** Sends a password-reset link. The reply is the same whether or not the email exists. */
export async function requestPasswordReset(input: { email: string }): Promise<ActionResult<undefined>> {
  try {
    const { email } = emailOnlySchema.parse(input);
    const supabase = await createClient();
    const redirectTo = `${window.location.origin}${withBase("/auth/reset")}`;
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error && /rate|seconds/i.test(error.message)) return { ok: false, error: "Too many emails were requested. Wait a few minutes and try again." };
    return { ok: true, data: undefined };
  } catch (e) {
    return fail(e);
  }
}

/** Sets a new password for the account signed in through a reset link. */
export async function setNewPassword(input: { password: string }): Promise<ActionResult<undefined>> {
  try {
    const { password } = newPasswordSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { ok: false, error: error.message };
  } catch (e) {
    return fail(e);
  }
  return goTo("/dashboard");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return goTo("/login");
}
