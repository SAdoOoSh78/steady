"use client";

// Signed-in area. Replaces the server proxy: checks the session in the browser,
// sends signed-out visitors to /login and new users to onboarding, and only then
// renders the app, so nothing private shows before the check passes.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ReminderWatcher } from "@/components/reminder-watcher";
import { getCheckin, getReminders, requireOnboarded } from "@/lib/data";
import { RedirectSignal } from "@/lib/nav";
import { useDataVersion } from "@/lib/refresh";
import type { Reminder } from "@/lib/types";

type Ready = { reminders: Reminder[]; tz: string; checkinDone: boolean };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const version = useDataVersion();
  const [ready, setReady] = useState<Ready | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { tz, today } = await requireOnboarded();
      const [reminders, todayCheckin] = await Promise.all([getReminders(), getCheckin(today)]);
      if (alive) setReady({ reminders: reminders.filter((r) => r.enabled), tz, checkinDone: !!todayCheckin });
    })().catch((e: unknown) => {
      if (!alive) return;
      if (e instanceof RedirectSignal) router.replace(e.path);
      else setError(e instanceof Error ? e.message : "Could not load your account.");
    });
    return () => {
      alive = false;
    };
  }, [router, version]);

  if (error) return <p role="alert" className="py-24 text-center text-sm text-destructive">{error}</p>;
  if (!ready) return <div className="min-h-dvh" aria-busy="true" />;
  return (
    <AppShell>
      {children}
      <ReminderWatcher reminders={ready.reminders} timezone={ready.tz} checkinDone={ready.checkinDone} />
    </AppShell>
  );
}
