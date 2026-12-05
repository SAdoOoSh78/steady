"use client";

import { ClientPage } from "@/components/client-page";
import { DownloadButton } from "@/components/download-button";
import { getContext, getReminders } from "@/lib/data";
import { formatTimestamp } from "@/lib/dates";
import { buttonVariants } from "@/components/ui/button";
import { LinkButton, PageHeader, Section } from "@/components/page";
import { signOut } from "@/app/actions/auth";
import { DeleteAllData, RemindersForm, SettingsForm } from "./settings-client";

async function load() {
  const { profile, settings, user, tz } = await getContext();
  const reminders = await getReminders();
  return (
    <div className="space-y-6">
      <PageHeader title="Settings & data management" />
      <SettingsForm initial={{ timezone: profile.timezone, preferred_theme: profile.preferred_theme, ...settings }} />

      <Section title="Reminders" description="Optional, discreet and fully customisable.">
        <RemindersForm reminders={reminders} />
      </Section>

      <Section title="Goals and baseline">
        <div className="flex flex-wrap gap-2">
          <LinkButton href="/progress/goals" variant="outline">Personal goals</LinkButton>
          <LinkButton href="/settings/baseline" variant="outline">Historical baseline</LinkButton>
        </div>
      </Section>

      <Section title="Export" description="Download everything stored for your account. Files are created in your browser and saved straight to your device.">
        <div className="flex flex-wrap gap-2">
          <DownloadButton kind="export" format="json">Full export (JSON)</DownloadButton>
          <DownloadButton kind="export" format="sessions-csv">Sessions (CSV)</DownloadButton>
          <DownloadButton kind="export" format="checkins-csv">Check-ins (CSV)</DownloadButton>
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
