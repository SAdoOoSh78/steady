"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ClientPage } from "@/components/client-page";
import { getContext, getGoals, getPreferences, getTemplates } from "@/lib/data";
import { formatDate, formatMinutes } from "@/lib/dates";
import { goalTitle } from "@/lib/analytics/goals";
import { GOAL_MODES, GOAL_TYPE_LABEL } from "@/lib/domain";
import { savePreferences } from "@/app/actions/planner";
import { Badge } from "@/components/ui/badge";
import { EmptyState, LinkButton, Notice, PageHeader, Section } from "@/components/page";
import { cn } from "@/lib/utils";
import type { Goal, GoalMode, Template, UserPreferences } from "@/lib/types";
import { GoalActions, GoalForm } from "./goal-form";
import { ProgressTabs } from "../tabs";

function ModePicker({ mode, onChange }: { mode: GoalMode; onChange: (m: GoalMode) => void }) {
  const [, start] = useTransition();
  return (
    <div role="radiogroup" aria-label="Goal mode" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {GOAL_MODES.map((m) => (
        <button key={m.value} type="button" role="radio" aria-checked={mode === m.value}
          onClick={() => start(async () => {
            onChange(m.value);
            const res = await savePreferences({ goal_mode: m.value });
            if (!res.ok) toast.error(res.error);
          })}
          className={cn("rounded-lg border p-3 text-left hover:bg-muted", mode === m.value && "border-primary ring-2 ring-primary/30")}>
          <div className="text-sm font-medium">{m.label}</div>
          <div className="text-xs text-muted-foreground">{m.description}</div>
        </button>
      ))}
    </div>
  );
}

function Goals({ today, goals, prefs, templates }: { today: string; goals: Goal[]; prefs: UserPreferences; templates: Template[] }) {
  const [mode, setMode] = useState<GoalMode>(prefs.goal_mode);
  const [editing, setEditing] = useState<Goal | null>(null);
  return (
    <div className="space-y-6">
      <Section title="Goal mode" description="None is forced and you can change it at any time. It changes suggestions and how the AI assistant frames its answers; it never changes what is recorded.">
        <ModePicker mode={mode} onChange={setMode} />
      </Section>

      <Section title="Personal targets" description="Set in the planner and routine settings; shown here together.">
        <dl className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div><dt className="text-xs text-muted-foreground">Default intended session duration</dt><dd>{formatMinutes(prefs.default_intended_minutes)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Default maximum session duration</dt><dd>{formatMinutes(prefs.default_max_minutes)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Bedtime protection</dt><dd>bed by {prefs.target_bedtime.slice(0, 5)}, minimum sleep {formatMinutes(prefs.min_sleep_minutes)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Study commitment</dt><dd>{prefs.weekly_study_target_minutes ? `${formatMinutes(prefs.weekly_study_target_minutes)} per week` : "—"}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Work commitment</dt><dd>{prefs.weekly_work_target_minutes ? `${formatMinutes(prefs.weekly_work_target_minutes)} per week` : "—"}</dd></div>
          <div className="flex items-end"><LinkButton href="/planner/setup" size="sm" variant="outline">Change targets</LinkButton></div>
        </dl>
      </Section>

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
                <GoalActions id={g.id} active={g.active} onEdit={() => { setEditing(g); window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" }); }} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No goals yet" description="Add a goal below or start from one of your earlier experiments." />
        )}
      </Section>
      <GoalForm today={today} editing={editing} onDone={() => setEditing(null)} templates={templates} mode={mode} />
    </div>
  );
}

async function load() {
  const [{ today }, goals, prefs, templates] = await Promise.all([getContext(), getGoals(), getPreferences(), getTemplates("goal")]);
  return (
    <div className="space-y-6">
      <PageHeader title="Goals and targets" description="Limits you choose yourself; change, pause or remove them at any time. A missed target is information, not a failure." />
      <ProgressTabs />
      <Notice>Goals are only evaluated on days and sessions you actually recorded. Unrecorded days never count as success, and a relapse is never treated as proof that change is impossible.</Notice>
      <Goals today={today} goals={goals} prefs={prefs} templates={templates} />
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Goals"} />;
}
