"use client";

import Link from "next/link";
import { ClientPage, type PageArgs } from "@/components/client-page";
import { getContext, getControlAssessments, getEarliestDate, getGoals, getSessions } from "@/lib/data";
import { addDays, bucketKeys, formatDate, formatMinutes, parseRange, rangeBounds, shortTime } from "@/lib/dates";
import { computeControl } from "@/lib/analytics/control";
import { mean, round } from "@/lib/analytics/stats";
import { SERIES } from "@/lib/domain";
import { Meter } from "@/components/charts";
import { EmptyState, fmt, HowCalculated, NOT_CLINICAL, Notice, PageHeader, RangeTabs, Section, StatCard, StatGrid } from "@/components/page";
import { ControlSnapshotForm, PlannedActualChart, WeeklyControlChart } from "./client";

async function load({ searchParams }: PageArgs) {
  const { today } = await getContext();
  const range = parseRange((await searchParams).range, "30d");
  const earliest = await getEarliestDate();
  const { start, end } = rangeBounds(range, today, earliest);
  const [sessions, goals, snapshots] = await Promise.all([getSessions(), getGoals(), getControlAssessments()]);
  const inRange = sessions.filter((s) => s.session_date >= start && s.session_date <= end);
  const c = computeControl(sessions, goals, start, end);
  const withIntent = [...inRange].filter((s) => s.intended_duration != null).sort((a, b) => (a.session_date + a.start_time).localeCompare(b.session_date + b.start_time));
  const overruns = withIntent.map((s) => s.duration_minutes - (s.intended_duration as number)).filter((d) => d > 0);
  const affected = inRange.filter((s) => s.cancelled_plans || s.sacrificed_sleep || s.postponed_study_work || s.broke_commitment || s.postponed_stopping);

  const paData = withIntent.slice(-40).map((s) => ({ id: s.id, label: `${formatDate(s.session_date, "d MMM")} ${shortTime(s.start_time)}`, intended: s.intended_duration, actual: s.duration_minutes, max: s.max_duration }));
  const weekly = bucketKeys(start, end, "week").map((w) => {
    const cc = computeControl(sessions, goals, w, addDays(w, 6));
    return { key: w, end: addDays(w, 6), label: formatDate(w, "d MMM"), score: cc.controlScore, within: cc.withinIntendedPct };
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Loss of control" description="How well consumption stays within your own intentions. Recording honestly is never penalised, and days without sessions are never rewarded." />
      <Notice>{NOT_CLINICAL}</Notice>
      <div className="flex justify-end"><RangeTabs current={range} basePath="/control" /></div>

      <StatGrid>
        <StatCard label="Personal control score" value={c.controlScore == null ? "—" : `${fmt(c.controlScore, 0)}/100`} sub={c.sessions ? `${c.sessions} sessions` : "no sessions in range"} />
        <StatCard label="Within intended duration" value={c.withinIntendedPct == null ? "—" : `${fmt(c.withinIntendedPct, 0)}%`} sub={`${c.sessionsWithIntention} with an intention`} />
        <StatCard label="Exceeded limits" value={c.exceededIntended} sub={overruns.length ? `average overrun ${formatMinutes(mean(overruns))}` : "no overruns"} />
        <StatCard label="Unsuccessful stop attempts" value={c.totalStopAttempts} sub="within sessions" />
        <StatCard label="Commitments affected" value={affected.length} sub="sessions with a cost" />
      </StatGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <PlannedActualChart data={paData} series={[{ key: "intended", label: "Intended", color: SERIES[1] }, { key: "actual", label: "Actual", color: SERIES[2] }]} />
        <WeeklyControlChart data={weekly} series={[{ key: "score", label: "Control score", color: SERIES[1] }, { key: "within", label: "% within intention", color: SERIES[3] }]} />
      </div>

      <Section title="Control score components" description={`${formatDate(start)} – ${formatDate(end)}. Every component is shown; nothing is hidden in the total.`}>
        {c.sessions === 0 ? (
          <EmptyState title="No sessions in this period" description="The control score is calculated from sessions only." />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-3">{c.scoreParts.map((p) => <Meter key={p.label} label={p.label} value={p.value} />)}</div>
            <table className="w-full text-sm">
              <tbody>
                {[
                  ["Days within daily limit", c.daysWithLimit ? `${fmt(c.dailyLimitPct, 0)}% of ${c.daysWithLimit}` : "no daily limit goal"],
                  ["Unplanned sessions", c.sessionsWithPlanAnswer ? `${fmt(c.unintendedPct, 0)}% of ${c.sessionsWithPlanAnswer} answered` : "not answered"],
                  ["Postponed stopping", c.postponedStopping],
                  ["Cancelled plans", c.cancelledPlans],
                  ["Sacrificed sleep", c.sacrificedSleep],
                  ["Postponed study or work", c.postponedStudyWork],
                  ["Broke a personal commitment", c.commitmentsBroken],
                  ["Average difficulty stopping", fmt(c.avgDifficultyStopping, 1, "/10")],
                ].map(([k, v]) => (
                  <tr key={String(k)} className="border-b last:border-0"><td className="py-1.5 pr-3 text-muted-foreground">{k}</td><td className="py-1.5 text-right tabular">{v}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <HowCalculated>
          <p>Score = average of whichever of these have data: A) % of sessions within their intended duration; B) % of consumption days within your daily-limit goal; C) % of sessions without a broken commitment; D) % of sessions that were planned.</p>
          <p>With no sessions there is no score: abstinence is not rewarded automatically, and recording a session never lowers the score by itself.</p>
        </HowCalculated>
      </Section>

      {affected.length > 0 && (
        <Section title="Sessions that affected commitments">
          <ul className="divide-y text-sm">
            {affected.slice(0, 15).map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <Link href={`/sessions/view?id=${s.id}`} className="font-medium tabular hover:underline">{formatDate(s.session_date, "d MMM")} {shortTime(s.start_time)}</Link>
                <span className="tabular">{formatMinutes(s.duration_minutes)}</span>
                <span className="text-muted-foreground">{[s.postponed_stopping && "postponed stopping", s.cancelled_plans && "cancelled plans", s.sacrificed_sleep && "sacrificed sleep", s.postponed_study_work && "postponed study/work", s.broke_commitment && "broke a commitment"].filter(Boolean).join(" · ")}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Control snapshot" description="Records attempts outside sessions — including returning after trying to quit or cut down — which sessions alone cannot show.">
        <ControlSnapshotForm />
        {snapshots.length > 0 && (
          <ul className="mt-5 divide-y border-t text-sm">
            {snapshots.slice(0, 12).map((s) => (
              <li key={s.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>{formatDate(s.period_start)} – {formatDate(s.period_end)}</span>
                <span className="text-muted-foreground tabular">
                  score {fmt(s.control_score, 0)} · {s.unsuccessful_control_attempts} failed attempts · returned after {s.returned_after_attempt ?? 0} of {s.reduction_attempts ?? 0} reduction attempts · {s.commitments_broken} commitments broken
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted-foreground">Average self-rated difficulty across snapshots: {fmt(round(mean(snapshots.map((s) => (s.answers_json as { selfRatedDifficulty?: number | null }).selfRatedDifficulty)), 1), 1, "/10")}</p>
      </Section>
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title="Loss of control" />;
}
