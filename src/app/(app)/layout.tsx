import { AppShell } from "@/components/app-shell";
import { ReminderWatcher } from "@/components/reminder-watcher";
import { getCheckin, getReminders, requireOnboarded } from "@/lib/data";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { tz, today } = await requireOnboarded();
  const [reminders, todayCheckin] = await Promise.all([getReminders(), getCheckin(today)]);
  return (
    <AppShell>
      {children}
      <ReminderWatcher reminders={reminders.filter((r) => r.enabled)} timezone={tz} checkinDone={!!todayCheckin} />
    </AppShell>
  );
}
