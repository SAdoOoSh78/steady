import type { Metadata } from "next";
import { Download } from "lucide-react";
import { getContext, getReminders } from "@/lib/data";
import { formatTimestamp } from "@/lib/dates";
import { buttonVariants } from "@/components/ui/button";
import { LinkButton, PageHeader, Section } from "@/components/page";
import { signOut } from "@/app/actions/auth";
import { DeleteAllData, RemindersForm, SettingsForm } from "./settings-client";

export const metadata: Metadata = { title: "Settings & data" };

export default async function SettingsPage() {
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

      <Section title="Export" description="Download everything stored for your account. Files are generated on request and not kept on the server.">
        <div className="flex flex-wrap gap-2">
          <a href="/api/export" className={buttonVariants({ variant: "outline" })}><Download aria-hidden /> Full export (JSON)</a>
          <a href="/api/export?format=sessions-csv" className={buttonVariants({ variant: "outline" })}><Download aria-hidden /> Sessions (CSV)</a>
          <a href="/api/export?format=checkins-csv" className={buttonVariants({ variant: "outline" })}><Download aria-hidden /> Check-ins (CSV)</a>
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
