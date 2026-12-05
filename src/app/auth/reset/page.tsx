"use client";

// Landing page of the password-reset email: signs in with the link, then lets the user choose a new password.

import Link from "next/link";
import { Suspense, useEffect, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { newPasswordSchema } from "@/lib/validation";
import { setNewPassword } from "@/app/actions/auth";
import { asset } from "@/lib/nav";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/form-controls";

function Reset() {
  const sp = useSearchParams();
  const [state, setState] = useState<"checking" | "ready" | "invalid">("checking");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { register, handleSubmit, formState } = useForm<z.infer<typeof newPasswordSchema>>({ resolver: zodResolver(newPasswordSchema), defaultValues: { password: "" } });

  useEffect(() => {
    const supabase = createClient();
    const code = sp.get("code");
    const tokenHash = sp.get("token_hash");
    const type = (sp.get("type") as EmailOtpType | null) ?? "recovery";
    (async () => {
      let ok = false;
      if (code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
      else if (tokenHash) ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
      else ok = !!(await supabase.auth.getSession()).data.session;
      setState(ok ? "ready" : "invalid");
    })();
  }, [sp]);

  if (state === "checking") return <p className="text-center text-sm text-muted-foreground">Checking your link…</p>;
  if (state === "invalid") {
    return (
      <div className="rounded-xl border bg-card p-6 text-sm">
        <p className="font-medium">This link is invalid or has expired</p>
        <p className="mt-1 text-muted-foreground">Request a new one, and open it in the same browser you requested it from.</p>
        <Link href="/forgot" className="mt-4 inline-block text-primary hover:underline">Request a new link</Link>
      </div>
    );
  }
  return (
    <form
      noValidate
      className="space-y-4 rounded-xl border bg-card p-6"
      onSubmit={handleSubmit((v) =>
        start(async () => {
          setError(null);
          const res = await setNewPassword(v);
          if (res && !res.ok) setError(res.error);
        }),
      )}
    >
      <h1 className="text-lg font-semibold">Choose a new password</h1>
      <Field label="New password" htmlFor="password" error={formState.errors.password?.message} hint="At least 10 characters. This also changes it for your other apps on the same Supabase project.">
        <TextInput id="password" type="password" autoComplete="new-password" {...register("password")} aria-invalid={!!formState.errors.password} />
      </Field>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Saving…" : "Save and continue"}</Button>
    </form>
  );
}

export default function ResetPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center justify-center gap-2 text-lg font-semibold tracking-tight">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={asset("/icon.svg")} alt="" className="size-7 rounded-md" />
          Steady
        </div>
        <Suspense>
          <Reset />
        </Suspense>
      </div>
    </div>
  );
}
