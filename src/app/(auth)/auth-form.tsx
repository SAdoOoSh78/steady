"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { authSchema, loginSchema } from "@/lib/validation";
import { signIn, signUp } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/form-controls";

type Values = z.infer<typeof authSchema>;

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(mode === "login" ? loginSchema : authSchema), defaultValues: { email: "", password: "" } });

  const onSubmit = (v: Values) =>
    start(async () => {
      setError(null);
      const res = mode === "login" ? await signIn(v) : await signUp(v);
      if (!res) return;
      if (!res.ok) setError(res.error);
      else if (mode === "signup") setSent(true);
    });

  if (sent) {
    return (
      <div className="rounded-xl border bg-card p-6 text-sm">
        <p className="font-medium">Check your email</p>
        <p className="mt-1 text-muted-foreground">Open the confirmation link we sent you, then sign in.</p>
        <Link href="/login" className="mt-4 inline-block text-primary underline-offset-4 hover:underline">Back to sign in</Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 rounded-xl border bg-card p-6" noValidate>
      <h1 className="text-lg font-semibold">{mode === "login" ? "Sign in" : "Create your private account"}</h1>
      <Field label="Email" htmlFor="email" error={formState.errors.email?.message}>
        <TextInput id="email" type="email" autoComplete="email" {...register("email")} aria-invalid={!!formState.errors.email} />
      </Field>
      <Field label="Password" htmlFor="password" error={formState.errors.password?.message} hint={mode === "signup" ? "At least 10 characters. A password manager is a good idea." : undefined}>
        <TextInput id="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} {...register("password")} aria-invalid={!!formState.errors.password} />
      </Field>
      {mode === "login" && <p className="-mt-2 text-right text-sm"><Link href="/forgot" className="text-primary hover:underline">Forgot your password?</Link></p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</Button>
      <p className="text-center text-sm text-muted-foreground">
        {mode === "login" ? (<>No account yet? <Link href="/signup" className="text-primary hover:underline">Create one</Link></>) : (<>Already have one? <Link href="/login" className="text-primary hover:underline">Sign in</Link></>)}
      </p>
    </form>
  );
}
