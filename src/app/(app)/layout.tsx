"use client";

// Signed-in area. Replaces the server proxy: checks the session in the browser,
// sends signed-out visitors to /login and new users to onboarding, and only then
// renders the app, so nothing private shows before the check passes.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ReminderWatcher, type PlannedReminder } from "@/components/reminder-watcher";
import { getActivities, getCheckin, getPreferences, getReminders, requireOnboarded } from "@/lib/data";
import { addDays } from "@/lib/dates";
import { fromWall } from "@/lib/planner/recurrence";
import { RedirectSignal } from "@/lib/nav";
import { useDataVersion } from "@/lib/refresh";
import type { Reminder } from "@/lib/types";

type Ready = { reminders: Reminder[]; planned: PlannedReminder[]; tz: string; checkinDone: boolean; infoPanel: boolean; discreet: boolean };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const version = useDataVersion();
  const [ready, setReady] = useState<Ready | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { tz, today } = await requireOnboarded();
      const [reminders, todayCheckin, prefs, acts] = await Promise.all([
        getReminders(), getCheckin(today),
        // Until the planner migration is applied the preferences table may not exist: fall back to defaults.
        getPreferences().catch(() => ({ info_panel: false, discreet_reminders: true })),
        getActivities({ fromIso: fromWall(`${today}T00:00`, tz), toIso: fromWall(`${addDays(today, 1)}T06:00`, tz) }).catch(() => []),
      ]);
      const planned = acts
        .filter((a) => a.kind === "femdom_planned" && !a.hidden && (a.status === "planned" || a.status === "in_progress"))
        .map((a) => ({ id: a.id, start: a.start_datetime, end: a.end_datetime, max: a.max_duration, reminders: a.reminders ?? {} }));
      if (alive) setReady({ reminders: reminders.filter((r) => r.enabled), planned, tz, checkinDone: !!todayCheckin, infoPanel: prefs.info_panel, discreet: prefs.discreet_reminders });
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
    <AppShell tz={ready.tz} infoPanel={ready.infoPanel}>
      {children}
      <ReminderWatcher reminders={ready.reminders} planned={ready.planned} timezone={ready.tz} checkinDone={ready.checkinDone} discreet={ready.discreet} />
    </AppShell>
  );
}
