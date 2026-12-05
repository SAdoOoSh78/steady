"use client";

import { ClientPage } from "@/components/client-page";
import { getContext, getGoals } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { goalTitle } from "@/lib/analytics/goals";
import { GOAL_TYPE_LABEL } from "@/lib/domain";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Notice, PageHeader, Section } from "@/components/page";
import { GoalActions, GoalForm } from "./goal-form";

async function load() {
  const [{ today }, goals] = await Promise.all([getContext(), getGoals()]);
  return (
    <div className="space-y-6">
      <PageHeader title="Personal goals" description="Your current preferred objective is controlled consumption. Set the limits that you choose; they can be changed or paused at any time." />
      <Notice>Goals are only evaluated on days and sessions you actually recorded. Unrecorded days never count as success.</Notice>
      <Section title="Your goals">
        {goals.length ? (
          <ul className="divide-y">
            {goals.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{goalTitle(g)}</div>
                  <div className="text-xs text-muted-foreground">{GOAL_TYPE_LABEL[g.goal_type]} · from {formatDate(g.start_date)}{g.end_date ? ` to ${formatDate(g.end_date)}` : ""}</div>
                </div>
                <Badge variant={g.active ? "secondary" : "outline"}>{g.active ? "Active" : "Paused"}</Badge>
                <GoalActions id={g.id} active={g.active} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No goals yet" description="Add a goal below or start from one of your earlier experiments." />
        )}
      </Section>
      <GoalForm today={today} />
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Goals"} />;
}
