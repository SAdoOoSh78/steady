"use client";

import { ClientPage, type PageArgs } from "@/components/client-page";
import { Target } from "lucide-react";
import {
  getCheckins, getContext, getControlAssessments, getEarliestDate, getEmotional, getFunctional, getGoals, getSessions, getSeverity,
} from "@/lib/data";
import { addDays, bucketFor, bucketKey, bucketKeys, bucketLabel, daysBetween, formatDate, formatMinutes, parseRange, rangeBounds } from "@/lib/dates";
import { averageSeries, consumptionFrequency, inRange, previousPeriod } from "@/lib/analytics/consumption";
import { evaluateGoals } from "@/lib/analytics/goals";
import { mean, round, sum } from "@/lib/analytics/stats";
import { SERIES } from "@/lib/domain";
import { Meter, TimeChart } from "@/components/charts";
import { Change, EmptyState, fmt, HowCalculated, LinkButton, Notice, PageHeader, RangeTabs, Section, StatCard, StatGrid } from "@/components/page";
import { computeControl } from "@/lib/analytics/control";
import { ProgressTabs } from "./tabs";
import { CompareChart, type Measure } from "./compare";

async function load({ searchParams }: PageArgs) {
  const { today } = await getContext();
  const range = parseRange((await searchParams).range, "90d");
  const [sessions, checkins, emotional, functional, severity, controls, goals, earliest] = await Promise.all([
    getSessions(), getCheckins(), getEmotional(), getFunctional(), getSeverity(), getControlAssessments(), getGoals(), getEarliestDate(),
  ]);
  const { start, end } = rangeBounds(range, today, earliest);
  const prev = previousPeriod(start, end);
  const bucket = bucketFor(start, end) === "day" ? "week" : bucketFor(start, end);
  const xLabel = bucket === "week" ? "Week of" : "Month";
  const cur = inRange(sessions, (s) => s.session_date, start, end);
  const old = inRange(sessions, (s) => s.session_date, prev.start, prev.end);
  const ckCur = inRange(checkins, (c) => c.checkin_date, start, end);
  const ckOld = inRange(checkins, (c) => c.checkin_date, prev.start, prev.end);
  const results = evaluateGoals(goals.filter((g) => g.active), sessions, checkins, start, end);

  // Intended vs actual: average per bucket over sessions that had an intention.
  const keys = bucketKeys(start, end, bucket);
  const intended = keys.map((k) => {
    const ss = cur.filter((s) => s.intended_duration != null && bucketKey(s.session_date, bucket) === k);
    return { key: k, label: bucketLabel(k, bucket), intended: round(mean(ss.map((s) => s.intended_duration)), 0), actual: round(mean(ss.map((s) => s.duration_minutes)), 0) };
  });
  const weeklyAvg = averageSeries(cur, (s) => s.session_date, { avg: (s) => s.duration_minutes }, start, end, bucket);
  const freq = keys.map((k, i) => {
    const kEnd = i + 1 < keys.length ? addDays(keys[i + 1], -1) : end;
    const f = consumptionFrequency(sessions, checkins, k > start ? k : start, kEnd < end ? kEnd : end);
    return { key: k, label: bucketLabel(k, bucket), days: f.consumptionDays, recorded: f.observedDays };
  });
  const sleep = averageSeries(checkins, (c) => c.checkin_date, { hours: (c) => (c.sleep_duration == null ? null : c.sleep_duration / 60) }, start, end, bucket);
  const levels = [...severity].filter((s) => s.assessment_date >= start && s.overall_score != null).reverse()
    .map((s) => ({ key: s.assessment_date, label: formatDate(s.assessment_date, "d MMM yy"), overall: Number(s.overall_score) }));
  const controlSeries = keys.map((k, i) => {
    const kEnd = i + 1 < keys.length ? addDays(keys[i + 1], -1) : end;
    return { key: k, label: bucketLabel(k, bucket), score: computeControl(sessions, goals, k, kEnd).controlScore, snapshot: round(mean(controls.filter((c) => c.assessment_date >= k && c.assessment_date <= kEnd).map((c) => c.control_score)), 1) };
  });

  // Measures for the comparison chart, one value per bucket.
  const perBucket = <T,>(rows: T[], getDate: (r: T) => string, get: (rs: T[]) => number | null) => keys.map((k, i) => {
    const kEnd = i + 1 < keys.length ? addDays(keys[i + 1], -1) : end;
    return get(rows.filter((r) => getDate(r) >= k && getDate(r) <= kEnd));
  });
  const measures: Measure[] = [
    { key: "hours", label: "Consumption hours", scale: "index", values: perBucket(cur, (s) => s.session_date, (rs) => (rs.length || ckCur.length ? sum(rs.map((s) => s.duration_minutes)) / 60 : null)) },
    { key: "urge", label: "Urge intensity", scale: "x10", values: perBucket(ckCur, (c) => c.checkin_date, (rs) => mean(rs.map((c) => c.urge_score))) },
    { key: "intrusive", label: "Intrusive thoughts", scale: "x10", values: perBucket(ckCur, (c) => c.checkin_date, (rs) => mean(rs.map((c) => c.intrusive_thought_score))) },
    { key: "stopping", label: "Difficulty stopping", scale: "x10", values: perBucket(cur, (s) => s.session_date, (rs) => mean(rs.map((s) => s.difficulty_stopping))) },
    { key: "emptiness", label: "Post-session emptiness", scale: "x10", values: perBucket(cur, (s) => s.session_date, (rs) => mean(rs.map((s) => s.outcome?.emptiness))) },
    { key: "loneliness", label: "Loneliness (check-ins)", scale: "x10", values: perBucket(ckCur, (c) => c.checkin_date, (rs) => mean(rs.map((c) => c.loneliness))) },
    { key: "stress", label: "Stress (check-ins)", scale: "x10", values: perBucket(ckCur, (c) => c.checkin_date, (rs) => mean(rs.map((c) => c.stress))) },
    { key: "sleepq", label: "Sleep quality", scale: "x10", values: perBucket(ckCur, (c) => c.checkin_date, (rs) => mean(rs.map((c) => c.sleep_quality))) },
    { key: "concentration", label: "Concentration", scale: "x10", values: perBucket(ckCur, (c) => c.checkin_date, (rs) => mean(rs.map((c) => c.concentration))) },
    { key: "control", label: "Personal control score", scale: "pct", values: controlSeries.map((c) => c.score) },
    { key: "emotional", label: "Emotional attachment", scale: "x10", values: perBucket(emotional, (e) => e.assessment_date, (rs) => mean(rs.map((e) => Number(e.emotional_attachment_score)))) },
    { key: "functional", label: "Functional impact", scale: "pct", values: perBucket(functional, (e) => e.assessment_date, (rs) => mean(rs.map((e) => Number(e.overall_impact)))) },
  ];

  // ---- Indicator comparison and the "hours alone are not recovery" rule ----
  const hoursNow = sum(cur.map((s) => s.duration_minutes)) / 60;
  const hoursBefore = sum(old.map((s) => s.duration_minutes)) / 60;
  const urgeNow = mean(ckCur.map((c) => c.urge_score)), urgeBefore = mean(ckOld.map((c) => c.urge_score));
  const emoNow = mean(emotional.filter((e) => e.assessment_date >= start && e.assessment_date <= end).map((e) => Number(e.emotional_attachment_score)));
  const emoBefore = mean(emotional.filter((e) => e.assessment_date >= prev.start && e.assessment_date <= prev.end).map((e) => Number(e.emotional_attachment_score)));
  const funNow = mean(functional.filter((e) => e.assessment_date >= start && e.assessment_date <= end).map((e) => Number(e.overall_impact)));
  const funBefore = mean(functional.filter((e) => e.assessment_date >= prev.start && e.assessment_date <= prev.end).map((e) => Number(e.overall_impact)));
  const diffStopNow = mean(cur.map((s) => s.difficulty_stopping)), diffStopBefore = mean(old.map((s) => s.difficulty_stopping));
  const worsened: string[] = [];
  if (urgeNow != null && urgeBefore != null && urgeNow - urgeBefore >= 0.5) worsened.push("urge intensity");
  if (funNow != null && funBefore != null && funNow - funBefore >= 5) worsened.push("functional impact");
  if (diffStopNow != null && diffStopBefore != null && diffStopNow - diffStopBefore >= 0.5) worsened.push("difficulty stopping");
  const hoursDown = hoursBefore > 0 && hoursNow < hoursBefore * 0.9;
  const coverage = round((ckCur.length / (daysBetween(start, end) + 1)) * 100, 0)!;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Progress & trends"
        description={`${formatDate(start)} – ${formatDate(end)}, compared with the same length of time before it (${formatDate(prev.start)} – ${formatDate(prev.end)}).`}
        actions={<LinkButton href="/progress/goals" variant="outline"><Target aria-hidden /> Manage goals</LinkButton>}
      />
      <ProgressTabs />
      <RangeTabs current={range} basePath="/progress" />

      {coverage < 70 && <Notice tone="warning">Check-ins were completed on {coverage}% of days in this period. Lower numbers may reflect missing records rather than real change.</Notice>}
      {hoursDown && worsened.length > 0 && (
        <Notice tone="warning">
          Consumption hours went down, but {worsened.join(" and ")} went up. Fewer hours alone is not the full picture of how things are going.
        </Notice>
      )}

      <StatGrid>
        <StatCard label="Consumption" value={`${hoursNow.toFixed(1)}h`} sub={<Change current={round(hoursNow, 1)} previous={round(hoursBefore, 1)} unit="h" goodWhen="neutral" />} />
        <StatCard label="Average session" value={formatMinutes(mean(cur.map((s) => s.duration_minutes)))} sub={<Change current={round(mean(cur.map((s) => s.duration_minutes)), 0)} previous={round(mean(old.map((s) => s.duration_minutes)), 0)} unit=" min" digits={0} />} />
        <StatCard label="Longest session" value={formatMinutes(cur.length ? Math.max(...cur.map((s) => s.duration_minutes)) : null)} />
        <StatCard label="Urge intensity" value={fmt(urgeNow, 1, "/10")} sub={<Change current={urgeNow} previous={urgeBefore} goodWhen="lower" />} />
        <StatCard label="Difficulty stopping" value={fmt(diffStopNow, 1, "/10")} sub={<Change current={diffStopNow} previous={diffStopBefore} goodWhen="lower" />} />
        <StatCard label="Emotional attachment" value={fmt(emoNow, 1, "/10")} sub={<Change current={emoNow} previous={emoBefore} />} />
        <StatCard label="Functional impact" value={fmt(funNow, 0, "/100")} sub={<Change current={funNow} previous={funBefore} goodWhen="lower" digits={0} />} />
        <StatCard label="Check-ins" value={ckCur.length} sub={`${coverage}% of days`} />
      </StatGrid>

      <Section title="Goal performance" description="Active goals, evaluated only on what you recorded in this period.">
        {results.length === 0 ? (
          <EmptyState title="No active goals" description="Goals are optional. Add one to see intended versus actual consumption." action={<LinkButton href="/progress/goals" size="sm">Add a goal</LinkButton>} />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {results.map((r) => (
              <div key={r.goal.id} className="rounded-lg border p-3">
                <Meter label={r.title} value={r.successRate} />
                <div className="mt-1 text-xs text-muted-foreground">{r.evaluated ? `${r.met} kept · ${r.exceeded} exceeded. ${r.detail}` : r.detail}</div>
              </div>
            ))}
          </div>
        )}
        <HowCalculated>
          <p>Success rate = units within the goal ÷ units evaluated. Units are sessions (session length), consumption days (daily limit, sleep protection, alternating days), recorded chosen weekdays (non-consumption days), or complete weeks with at least 4 recorded days (weekly targets).</p>
        </HowCalculated>
      </Section>

      <CompareChart labels={keys.map((k) => bucketLabel(k, bucket))} keys={keys} measures={measures} initial={["hours", "urge", "control"]} />

      <div className="grid gap-4 lg:grid-cols-2">
        <TimeChart title="Intended vs actual session length" description="Average over sessions that had an intended duration." data={intended} series={[{ key: "intended", label: "Intended", color: SERIES[1] }, { key: "actual", label: "Actual", color: SERIES[2] }]} kind="bar" unit=" min" xLabel={xLabel} />
        <TimeChart title="Average session duration" data={weeklyAvg} series={[{ key: "avg", label: "Average", color: SERIES[1] }]} unit=" min" xLabel={xLabel} />
        <TimeChart title="Consumption days" description="Days with consumption out of days recorded." data={freq} series={[{ key: "days", label: "Consumption days", color: SERIES[1] }, { key: "recorded", label: "Recorded days", color: SERIES[3] }]} kind="bar" xLabel={xLabel} />
        <TimeChart title="Sleep" data={sleep} series={[{ key: "hours", label: "Average sleep", color: SERIES[1] }]} unit="h" xLabel={xLabel} />
        <TimeChart title="Personal control score" description="Calculated from sessions per period, and the average of saved snapshots." data={controlSeries} series={[{ key: "score", label: "From sessions", color: SERIES[1] }, { key: "snapshot", label: "Snapshots", color: SERIES[2] }]} yMax={100} xLabel={xLabel} />
        <TimeChart title="Estimated overall score" description="Saved estimated assessments (0–100)." data={levels} series={[{ key: "overall", label: "Overall estimate", color: SERIES[1] }]} yMax={100} xLabel="Assessment" emptyText="No saved estimates in this period." />
      </div>
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Progress & trends"} />;
}
