"use client";

import { ClientPage, type PageArgs } from "@/components/client-page";
import { PageHeader } from "@/components/page";
import { getCategories, getContext, getPreferences } from "@/lib/data";
import { isISODate } from "@/lib/dates";
import { PlannerLinks, SetupNotice, WeekPlanner } from "../views";

async function load({ searchParams }: PageArgs) {
  const [{ tz, today }, prefs, categories] = await Promise.all([getContext(), getPreferences(), getCategories()]);
  const d = (await searchParams).date;
  return (
    <div className="space-y-4">
      <PageHeader title="Weekly planner" description="All seven days at a glance. Drag blocks between days; planned sessions are optional and checked against sleep, study, work and appointments." actions={<PlannerLinks />} />
      <SetupNotice prefs={prefs} />
      <WeekPlanner tz={tz} today={today} prefs={prefs} categories={categories} initialDate={isISODate(d) ? d : undefined} />
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title="Weekly planner" />;
}
