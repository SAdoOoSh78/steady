"use client";

import Link from "next/link";
import { ClientPage } from "@/components/client-page";
import { getCategories, getCheckins, getContext, getGoals, getPreferences, getSessions, getUrges } from "@/lib/data";
import { addDays, dateOfTimestamp, eachDay, formatDate, formatMinutes, hourOfTimestamp, shortTime, weekStart } from "@/lib/dates";
import { ALTERNATIVE_ACTIVITIES, GOAL_MODE_LABEL, SERIES, TRIGGER_LABEL } from "@/lib/domain";
import { evaluateGoals } from "@/lib/analytics/goals";
import { observedDates } from "@/lib/analytics/consumption";
import { TimeChart } from "@/components/charts";
import { EmptyState, LinkButton, Notice, PageHeader, Section } from "@/components/page";
import { ProgressTabs } from "../tabs";
import { Alternatives, GradualAdjustment, UrgeDelayTimer } from "./tools";

async function load() {
  const { today, tz } = await getContext();
  const from = addDays(today, -29);
  const [urges, sessions, checkins, goals, categories, prefs] = await Promise.all([getUrges(), getSessions({ from: addDays(today, -60) }), getCheckins({ from: addDays(today, -60) }), getGoals(), getCategories(), getPreferences()]);
  const recentUrges = urges.filter((u) => dateOfTimestamp(u.occurred_at, tz) >= from);
  const triggerRows = Object.entries(TRIGGER_LABEL).map(([k, label]) => {
    const u = recentUrges.filter((x) => x.trigger_categories.includes(k));
    return { key: k, label, count: u.length, consumed: u.filter((x) => x.resulted_in_consumption).length, resisted: u.filter((x) => x.resisted).length };
  }).filter((t) => t.count > 0).sort((a, b) => b.count - a.count);
  const byHour = Array.from({ length: 24 }, (_, h) => ({ label: `${String(h).padStart(2, "0")}`, urges: recentUrges.filter((u) => hourOfTimestamp(u.occurred_at, tz) === h).length }));

  // Two most recent complete weeks for gradual adjustment.
  const thisWeek = weekStart(today);
  const observed = observedDates(sessions, checkins);
  const recentWeeks = [addDays(thisWeek, -14), addDays(thisWeek, -7)].map((w) => {
    const days = eachDay(w, addDays(w, 6));
    return { week: formatDate(w, "d MMM"), minutes: sessions.filter((s) => days.includes(s.session_date)).reduce((a, s) => a + s.duration_minutes, 0), recorded: days.filter((d) => observed.has(d)).length };
  });
  const weeklyGoal = goals.find((g) => g.active && g.goal_type === "weekly_minutes") ?? null;
  const needReflection = sessions.filter((s) => s.intended_duration != null && s.duration_minutes > s.intended_duration && !s.limit_reflection).slice(0, 6);
  const commitments = evaluateGoals(goals.filter((g) => g.active && (g.goal_type === "protected_commitment" || g.goal_type === "sleep_protection")), sessions, checkins, addDays(today, -27), today);

  return (
    <div className="space-y-6">
      <PageHeader title="Behaviour-change tools" description={`Optional support that fits your chosen mode (${GOAL_MODE_LABEL[prefs.goal_mode].toLowerCase()}). Nothing here shames a missed target or treats a setback as proof that change is impossible.`} />
      <ProgressTabs />

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Urge delay timer" description="Pause before deciding. The outcome is saved as an urge event, whatever it is."><UrgeDelayTimer tz={tz} /></Section>
        <Section title="Alternative activities" description="Your own categories first, then general ideas."><Alternatives categories={categories} ideas={ALTERNATIVE_ACTIVITIES} tz={tz} /></Section>
      </div>

      <Section title="Trigger identification" description="Logged urges in the last 30 days. Counts describe your records; they do not prove what causes the urges.">
        {triggerRows.length === 0 ? (
          <EmptyState title="No urges with triggers logged in the last 30 days" action={<LinkButton href="/urges/urge/new" size="sm">Log an urge</LinkButton>} />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground"><tr><th className="py-1 text-left font-medium">Trigger</th><th className="py-1 text-right font-medium">Urges</th><th className="py-1 text-right font-medium">Led to consumption</th><th className="py-1 text-right font-medium">Resisted</th></tr></thead>
              <tbody>
                {triggerRows.map((t) => (
                  <tr key={t.key} className="border-t"><td className="py-1.5">{t.label}</td><td className="py-1.5 text-right tabular">{t.count}</td><td className="py-1.5 text-right tabular">{t.consumed}</td><td className="py-1.5 text-right tabular">{t.resisted}</td></tr>
                ))}
              </tbody>
            </table>
            <TimeChart title="Urges by hour of day" data={byHour} series={[{ key: "urges", label: "Urges", color: SERIES[1] }]} kind="bar" xLabel="Hour" height={180} brush={false} />
          </div>
        )}
      </Section>

      {(prefs.goal_mode === "reduce_gradually" || weeklyGoal) && (
        <Section title="Gradual target adjustment" description="Based on your two most recent complete weeks.">
          <GradualAdjustment recentWeeks={recentWeeks} goal={weeklyGoal} today={today} />
        </Section>
      )}

      <Section title="Reflection after exceeding a limit" description="Sessions that ran over their intended duration and have no reflection yet.">
        {needReflection.length === 0 ? <p className="text-sm text-muted-foreground">Nothing waiting.</p> : (
          <ul className="divide-y text-sm">
            {needReflection.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{formatDate(s.session_date, "EEE d MMM")} {shortTime(s.start_time)} · over by {formatMinutes(s.duration_minutes - (s.intended_duration as number))}</span>
                <Link href={`/sessions/view?id=${s.id}`} className="text-primary hover:underline">Add a reflection</Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Commitment tracking" description="Protected commitments and sleep protection, last 28 days.">
          {commitments.length === 0 ? (
            <EmptyState title="No commitment goals" action={<LinkButton href="/progress/goals" size="sm">Add one</LinkButton>} />
          ) : (
            <ul className="space-y-2 text-sm">{commitments.map((c) => <li key={c.goal.id}><div className="font-medium">{c.title}</div><div className="text-xs text-muted-foreground">{c.detail}</div></li>)}</ul>
          )}
        </Section>
        <Section title="Weekly review and sleep protection">
          <div className="space-y-2 text-sm">
            <p>The weekly planner shows a full weekly summary with a short review form.</p>
            <LinkButton href="/planner/week" size="sm" variant="outline">Open the weekly review</LinkButton>
            <p className="pt-2">A discreet “protect bedtime” reminder can be set in Settings → Reminders. Your planner warns when a planned session would cut into your minimum sleep.</p>
            <LinkButton href="/settings" size="sm" variant="outline">Reminders</LinkButton>
          </div>
        </Section>
      </div>
      <Notice>If urges or consumption feel out of your control and this worries you, talking to a GP, psychologist or sexologist can help. This app cannot assess or treat any condition.</Notice>
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title="Tools" />;
}
