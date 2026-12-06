"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { ClientPage, type PageArgs } from "@/components/client-page";
import { getActivities, getCategories, getCheckins, getContext, getEarliestDate, getEmotional, getPreferences, getSessions } from "@/lib/data";
import { addDays, formatDate, parseRange, rangeBounds } from "@/lib/dates";
import { CATEGORY_GROUPS, SERIES } from "@/lib/domain";
import { fromWall } from "@/lib/planner/recurrence";
import { routineAnalytics, type RoutineFinding } from "@/lib/analytics/routine";
import { TimeChart } from "@/components/charts";
import { NativeSelect } from "@/components/form-controls";
import { HowCalculated, Notice, PageHeader, RangeTabs, Section, StatCard, StatGrid } from "@/components/page";
import { cn } from "@/lib/utils";
import type { ActivityCategory } from "@/lib/types";
import { ProgressTabs } from "../tabs";

function CategoryFilter({ categories, current }: { categories: ActivityCategory[]; current: string | null }) {
  const router = useRouter();
  const sp = useSearchParams();
  return (
    <NativeSelect aria-label="Study measure" className="h-9 w-64" value={current ?? ""} onChange={(e) => {
      const q = new URLSearchParams(sp.toString());
      if (e.target.value) q.set("category", e.target.value); else q.delete("category");
      router.push(`/progress/routine?${q.toString()}`);
    }}>
      <option value="">Study = all study and learning</option>
      {CATEGORY_GROUPS.filter((g) => g.value === "education" || g.value === "development").map((g) => (
        <optgroup key={g.value} label={g.label}>
          {categories.filter((c) => c.group_key === g.value).map((c) => <option key={c.id} value={c.id}>Study = {c.name}</option>)}
        </optgroup>
      ))}
    </NativeSelect>
  );
}

function FindingCard({ f }: { f: RoutineFinding }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-medium">{f.title}</h3>
        {f.kind === "correlation" && f.r != null && <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs tabular">r = {f.r}</span>}
        {f.kind === "groups" && f.groups?.meaningful && <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs">notable</span>}
      </div>
      {f.kind === "groups" && f.groups && f.groups.nA + f.groups.nB > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2 text-center">
          {[[f.groups.labelA, f.groups.meanA, f.groups.nA], [f.groups.labelB, f.groups.meanB, f.groups.nB]].map(([l, m, n]) => (
            <div key={String(l)} className="rounded-lg bg-muted/40 p-2">
              <div className="text-xs text-muted-foreground">{String(l)}</div>
              <div className="text-xl font-semibold tabular">{m == null ? "—" : `${m}${f.groups!.unit}`}</div>
              <div className="text-[11px] text-muted-foreground">{String(n)} days</div>
            </div>
          ))}
        </div>
      )}
      <p className={cn("mt-3 text-sm", f.n < 7 && "text-muted-foreground")}>{f.text}</p>
    </div>
  );
}

async function load({ searchParams }: PageArgs) {
  const sp = await searchParams;
  const { today, tz } = await getContext();
  const range = parseRange(sp.range, "90d");
  const [earliest, categories, prefs, emotional] = await Promise.all([getEarliestDate(), getCategories(), getPreferences(), getEmotional()]);
  const { start, end } = rangeBounds(range, today, earliest);
  const [sessions, checkins, activities] = await Promise.all([
    getSessions({ from: start, to: end }), getCheckins({ from: start, to: addDays(end, 1) }),
    getActivities({ fromIso: fromWall(`${addDays(start, -14)}T00:00`, tz), toIso: fromWall(`${addDays(end, 1)}T00:00`, tz) }),
  ]);
  const categoryId = typeof sp.category === "string" && categories.some((c) => c.id === sp.category) ? sp.category : null;
  const a = routineAnalytics({ sessions, checkins, activities, categories, emotional, prefs, tz, start, end, categoryId });
  const chartDays = a.daily.map((d) => ({ key: d.date, label: formatDate(d.date, "d MMM"), consumption: d.consumption == null ? null : Math.round((d.consumption / 60) * 10) / 10, study: d.study == null ? null : Math.round((d.study / 60) * 10) / 10, sleep: d.sleepAfter == null ? null : Math.round((d.sleepAfter / 60) * 10) / 10 }));

  return (
    <div className="space-y-6">
      <PageHeader title="Routine and consumption" description={`How your schedule and consumption relate, ${formatDate(start)} – ${formatDate(end)}. Correlations are observations, not proof of cause.`} />
      <ProgressTabs />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CategoryFilter categories={categories} current={categoryId} />
        <RangeTabs current={range} basePath="/progress/routine" extra={categoryId ? { category: categoryId } : undefined} />
      </div>
      <Notice>Only days with a record (a check-in, a session or a planned block with an outcome) are used. Next-day measures come from the following day&apos;s check-in.</Notice>

      <StatGrid>
        <StatCard label="Recorded days" value={`${a.summary.observedDays} / ${a.summary.days}`} />
        <StatCard label="Late-night session days" value={a.summary.lateNightDays} sub="starting 22:00–05:00 or past midnight" />
        <StatCard label="Average daily adherence" value={a.summary.avgAdherence == null ? "—" : `${a.summary.avgAdherence}%`} sub="days with recorded outcomes" href="/planner/week" />
      </StatGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <TimeChart title="Consumption and study per day" description="Hours. Gaps = no record that day." data={chartDays} series={[{ key: "consumption", label: "Consumption", color: SERIES[2] }, { key: "study", label: "Study", color: SERIES[1] }]} unit="h" xLabel="Day" />
        <TimeChart title="Consumption and the following night's sleep" description="Hours." data={chartDays} series={[{ key: "consumption", label: "Consumption", color: SERIES[2] }, { key: "sleep", label: "Sleep after", color: SERIES[7] }]} unit="h" xLabel="Day" />
        <TimeChart title="Planned versus actual schedule" description="Daily adherence (% of planned time done, for blocks with a recorded outcome)." data={a.adherenceSeries.map((d) => ({ ...d, label: formatDate(d.key, "d MMM") }))} series={[{ key: "adherence", label: "Adherence", color: SERIES[1] }]} yMax={100} xLabel="Day" />
        <TimeChart title="Weekly sessions vs study and work" description="Weeks with at least 4 recorded days." data={a.weekly.map((w) => ({ key: w.week, label: formatDate(w.week, "d MMM"), sessions: w.sessions, productivity: w.productivity }))} series={[{ key: "sessions", label: "Sessions", color: SERIES[2] }, { key: "productivity", label: "Study + work hours", color: SERIES[1] }]} kind="bar" xLabel="Week of" />
      </div>

      <Section title="Observations" description="Each comparison states how many days it rests on.">
        <div className="grid gap-3 md:grid-cols-2">{a.findings.map((f) => <FindingCard key={f.id} f={f} />)}</div>
        <HowCalculated>
          <p>Associations use Pearson&apos;s r over days that have both values (at least 7 days; 4 weeks or 4 assessments for the weekly and attachment comparisons). |r| below 0.1 is described as no clear association, below 0.3 weak, below 0.5 moderate, otherwise strong.</p>
          <p>Group comparisons (e.g. days with a late-night session vs other recorded days) use Welch&apos;s t-test and need at least 5 days in each group; a difference is called notable only when p &lt; 0.05 and the effect size is at least 0.5.</p>
          <p>Study minutes come from the planner (completed blocks) when that day has study blocks with a recorded outcome, otherwise from the check-in.</p>
        </HowCalculated>
      </Section>
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title="Routine and consumption" />;
}
