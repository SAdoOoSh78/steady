"use client";

import { ClientPage, type PageArgs } from "@/components/client-page";
import { AuthForm } from "../auth-form";

async function load({ searchParams }: PageArgs) {
  const { error } = await searchParams;
  return (
    <>
      {error && <p role="alert" className="mb-4 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">That link was invalid or has expired. Please sign in again.</p>}
      <AuthForm mode="login" />
    </>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Sign in"} />;
}
