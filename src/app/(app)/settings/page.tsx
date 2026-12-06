"use client";

import { ClientPage } from "@/components/client-page";
import { DownloadButton } from "@/components/download-button";
import { getContext, getPreferences, getReminders } from "@/lib/data";
import { formatTimestamp } from "@/lib/dates";
import { buttonVariants } from "@/components/ui/button";
import { LinkButton, PageHeader, Section } from "@/components/page";
import { signOut } from "@/app/actions/auth";
import { DeleteAllData, RemindersForm, SettingsForm } from "./settings-client";
import { DiscreetToggle } from "./discreet";

async function load() {
  const { profile, settings, user, tz } = await getContext();
  const [reminders, prefs] = await Promise.all([getReminders(), getPreferences()]);
  return (
    <div className="space-y-6">
      <PageHeader title="Settings & data management" />
      <SettingsForm initial={{ timezone: profile.timezone, preferred_theme: profile.preferred_theme, ...settings }} />

      <Section title="Reminders" description="Optional, discreet and fully customisable. They appear while the app is open (as a notification if you allow it).">
        <DiscreetToggle initial={prefs.discreet_reminders} />
        <RemindersForm reminders={reminders} />
      </Section>

      <Section title="Goals, routine, templates and baseline">
        <div className="flex flex-wrap gap-2">
          <LinkButton href="/progress/goals" variant="outline">Goals and goal mode</LinkButton>
          <LinkButton href="/planner/setup" variant="outline">Routine, sleep and targets</LinkButton>
          <LinkButton href="/planner/categories" variant="outline">Activity categories</LinkButton>
          <LinkButton href="/settings/templates" variant="outline">Templates</LinkButton>
          <LinkButton href="/settings/baseline" variant="outline">Historical baseline</LinkButton>
        </div>
      </Section>

      <Section title="Export" description="Download everything stored for your account. Files are created in your browser and saved straight to your device.">
        <div className="flex flex-wrap gap-2">
          <DownloadButton kind="export" format="json">Full export (JSON)</DownloadButton>
          <DownloadButton kind="export" format="sessions-csv">Sessions (CSV)</DownloadButton>
          <DownloadButton kind="export" format="checkins-csv">Check-ins (CSV)</DownloadButton>
          <DownloadButton kind="export" format="activities-csv">Schedule (CSV)</DownloadButton>
          <DownloadButton kind="export" format="urges-csv">Urges (CSV)</DownloadButton>
        </div>
      </Section>

      <Section title="Account">
        <div className="space-y-4 text-sm">
          <p className="text-muted-foreground">Signed in as {user.email}. Account created {formatTimestamp(profile.created_at, tz, "d MMM yyyy")}.</p>
          <form action={signOut}><button type="submit" className={buttonVariants({ variant: "outline" })}>Sign out</button></form>
          <div className="border-t pt-4">
            <p className="mb-2 text-muted-foreground">Deleting your data removes every Steady record for this account. The login itself is managed by the authentication provider and is shared with any other apps on the same project; remove it there if you no longer need it.</p>
            <DeleteAllData />
          </div>
        </div>
      </Section>
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Settings & data"} />;
}
