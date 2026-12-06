"use client";

import { ClientPage, type PageArgs } from "@/components/client-page";
import { PageHeader } from "@/components/page";
import { getCategories, getContext, getPreferences } from "@/lib/data";
import { isISODate } from "@/lib/dates";
import { DayPlanner, PlannerLinks, SetupNotice } from "../views";

async function load({ searchParams }: PageArgs) {
  const [{ tz, today }, prefs, categories] = await Promise.all([getContext(), getPreferences(), getCategories()]);
  const d = (await searchParams).date;
  return (
    <div className="space-y-4">
      <PageHeader title="Daily planner" description="Your whole day from early morning to late night. Click or drag on empty time to add, drag blocks to move, pull an edge to resize." actions={<PlannerLinks />} />
      <SetupNotice prefs={prefs} />
      <DayPlanner tz={tz} today={today} prefs={prefs} categories={categories} initialDate={isISODate(d) ? d : undefined} />
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title="Daily planner" />;
}
