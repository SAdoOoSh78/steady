"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { emailOnlySchema } from "@/lib/validation";
import { requestPasswordReset } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/form-controls";

export function ForgotForm() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { register, handleSubmit, formState } = useForm<z.infer<typeof emailOnlySchema>>({ resolver: zodResolver(emailOnlySchema), defaultValues: { email: "" } });

  if (sent) {
    return (
      <div className="rounded-xl border bg-card p-6 text-sm">
        <p className="font-medium">Check your email</p>
        <p className="mt-1 text-muted-foreground">If an account exists for that address, a link to set a new password is on its way. Open it in this same browser.</p>
        <Link href="/login" className="mt-4 inline-block text-primary underline-offset-4 hover:underline">Back to sign in</Link>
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
          const res = await requestPasswordReset(v);
          if (!res.ok) setError(res.error);
          else setSent(true);
        }),
      )}
    >
      <h1 className="text-lg font-semibold">Reset your password</h1>
      <p className="text-sm text-muted-foreground">Enter your email and we will send you a link to choose a new password.</p>
      <Field label="Email" htmlFor="email" error={formState.errors.email?.message}>
        <TextInput id="email" type="email" autoComplete="email" {...register("email")} aria-invalid={!!formState.errors.email} />
      </Field>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Sending…" : "Send reset link"}</Button>
      <p className="text-center text-sm text-muted-foreground"><Link href="/login" className="text-primary hover:underline">Back to sign in</Link></p>
    </form>
  );
}
