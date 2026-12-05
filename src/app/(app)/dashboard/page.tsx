"use client";

import { ClientPage, type PageArgs } from "@/components/client-page";
import Link from "next/link";
import { CalendarCheck, CircleCheck, Plus, Zap } from "lucide-react";
import {
  getCheckins, getContext, getDependency, getEarliestDate, getEmotional, getFunctional, getIdentity, getSessions, getSeverity, getUrges,
} from "@/lib/data";
import { bucketFor, dateOfTimestamp, formatDate, formatHours, formatMinutes, parseRange, RANGE_LABELS, rangeBounds } from "@/lib/dates";
import { averageSeries, consumptionSeries, dashboardStats, durationDistribution } from "@/lib/analytics/consumption";
import { generateInsights } from "@/lib/analytics/insights";
import { assessmentSeries } from "@/lib/analytics/series";
import { impactCategory, IMPACT_CATEGORY_LABEL } from "@/lib/analytics/questionnaire-scoring";
import { mean, round } from "@/lib/analytics/stats";
import { LEVELS } from "@/lib/analytics/severity";
import { SERIES } from "@/lib/domain";
import { TimeChart } from "@/components/charts";
import { EmptyState, fmt, HowCalculated, LinkButton, PageHeader, RangeTabs, Section, StatCard, StatGrid } from "@/components/page";

async function load({ searchParams }: PageArgs) {
  const { tz, today } = await getContext();
  const range = parseRange((await searchParams).range);
  const [sessions, checkins, urges, emotional, identity, dependency, functional, severity, earliest] = await Promise.all([
    getSessions(), getCheckins(), getUrges(), getEmotional(), getIdentity(), getDependency(), getFunctional(), getSeverity(), getEarliestDate(),
  ]);
  const { start, end } = rangeBounds(range, today, earliest);
  const bucket = bucketFor(start, end);
  const st = dashboardStats(sessions, checkins, today, start, end);

  const inR = <T extends { assessment_date: string }>(rows: T[]) => rows.filter((r) => r.assessment_date >= start && r.assessment_date <= end);
  const latest = <T,>(rows: T[]) => rows[0] ?? null; // data layer returns newest first
  const emoAvg = mean(inR(emotional).map((e) => Number(e.emotional_attachment_score)));
  const idAvg = mean(inR(identity).map((e) => Number(e.identity_attachment_score)));
  const lastEmo = latest(emotional), lastId = latest(identity), lastFun = latest(functional);
  const lastSev = severity.find((s) => s.overall_monitoring_level != null);
  const todayCheckin = checkins.find((c) => c.checkin_date === today);

  const initialMissing = [
    !emotional.length && { href: "/attachment/new", label: "Emotional attachment" },
    !identity.length && { href: "/identity/new", label: "Identity attachment" },
    !dependency.length && { href: "/identity/dependency/new", label: "Dependency and reliance" },
    !functional.length && { href: "/impact/new", label: "Functional impact" },
  ].filter(Boolean) as { href: string; label: string }[];

  const insights = generateInsights({ sessions, checkins, emotional, start, end });

  // ---- chart data --------------------------------------------------------
  const typeSeries = [
    { key: "orgasmHours", label: "Orgasm", color: SERIES[1] },
    { key: "goonHours", label: "Gooning", color: SERIES[2] },
    { key: "otherHours", label: "Other", color: SERIES[3] },
  ];
  const daily = consumptionSeries(sessions, start, end, bucket);
  const weekly = consumptionSeries(sessions, start, end, "week");
  const monthly = consumptionSeries(sessions, start, end, "month");
  const sessionsInRange = sessions.filter((s) => s.session_date >= start && s.session_date <= end);
  const dist = durationDistribution(sessionsInRange);
  const byType = [
    { label: "Orgasm", sessions: st.orgasmSessions },
    { label: "Gooning", sessions: st.goonSessions },
    { label: "Other", sessions: st.otherSessions },
  ];
  const urgeEventsByDate = urges.map((u) => ({ date: dateOfTimestamp(u.occurred_at, tz), intensity: u.intensity }));
  const urgeCheckin = averageSeries(checkins, (c) => c.checkin_date, { checkin: (c) => c.urge_score }, start, end, bucket);
  const urgeEvents = averageSeries(urgeEventsByDate, (u) => u.date, { events: (u) => u.intensity }, start, end, bucket);
  const urgeData = urgeCheckin.map((p, i) => ({ ...p, events: urgeEvents[i].events }));
  const thoughts = averageSeries(checkins, (c) => c.checkin_date, { intensity: (c) => c.intrusive_thought_score, frequency: (c) => c.thought_frequency }, start, end, bucket);
  const emoSeries = assessmentSeries(emotional, { score: (e) => e.emotional_attachment_score }, start, end);
  const idSeries = assessmentSeries(identity, { score: (e) => e.identity_attachment_score }, start, end);
  const depSeries = assessmentSeries(dependency, {
    preoccupation: (d) => d.preoccupation_score, reliance: (d) => d.emotional_reliance_score, reward: (d) => d.reward_comparison_score, need: (d) => d.perceived_need_score,
  }, start, end);
  const funSeries = assessmentSeries(functional, { overall: (f) => f.overall_impact }, start, end);
  const xLabel = bucket === "day" ? "Day" : bucket === "week" ? "Week of" : "Month";

  const longest = st.longestSession;
  const sleepImpact = lastFun?.sleep_impact;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={`Overview for ${formatDate(start)} – ${formatDate(end)}. Only recorded data is used; days without records are not treated as zero.`}
        actions={
          <>
            <LinkButton href="/sessions/new"><Plus aria-hidden /> Session</LinkButton>
            <LinkButton href="/checkin" variant="outline"><CalendarCheck aria-hidden /> Check-in</LinkButton>
            <LinkButton href="/urges/urge/new" variant="outline"><Zap aria-hidden /> Urge</LinkButton>
          </>
        }
      />

      {initialMissing.length > 0 && (
        <Section title="Complete your initial assessments" description="No current scores were assigned from your history. These give the first real measurements.">
          <div className="flex flex-wrap gap-2">
            {initialMissing.map((m) => <LinkButton key={m.href} href={m.href} variant="secondary" size="sm">{m.label}</LinkButton>)}
          </div>
        </Section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm">
          {todayCheckin ? (
            <span className="inline-flex items-center gap-1.5 text-muted-foreground"><CircleCheck className="size-4 text-[color:var(--status-good)]" aria-hidden /> Today&apos;s check-in done</span>
          ) : (
            <Link href="/checkin" className="text-primary hover:underline">Today&apos;s check-in is not done yet</Link>
          )}
        </div>
        <RangeTabs current={range} basePath="/dashboard" />
      </div>

      <StatGrid>
        <StatCard label="Today" value={formatHours(st.minutesToday)} sub="consumption" />
        <StatCard label="This week" value={formatHours(st.minutesThisWeek)} sub={`${st.sessionsThisWeek} sessions since Monday`} />
        <StatCard label="This month" value={formatHours(st.minutesThisMonth)} sub="consumption" />
        <StatCard label="Average session" value={formatMinutes(st.avgSessionMinutes)} sub={`${st.rangeSessions} sessions · ${RANGE_LABELS[range]}`} />
        <StatCard label="Longest session" value={formatMinutes(longest?.duration_minutes)} sub={longest ? formatDate(longest.session_date) : "none recorded"} />
        <StatCard label="Orgasm sessions" value={st.orgasmSessions} sub={RANGE_LABELS[range]} />
        <StatCard label="Gooning (no orgasm)" value={st.goonSessions} sub={RANGE_LABELS[range]} />
        <StatCard label="Urge intensity" value={fmt(st.avgUrge, 1, "/10")} sub={`daily check-ins (${st.checkinsInRange})`} />
        <StatCard label="Intrusive thoughts" value={fmt(st.avgIntrusive, 1, "/10")} sub="average intensity" />
        <StatCard label="Difficulty stopping" value={fmt(st.avgDifficultyStopping, 1, "/10")} sub="sessions average" />
        <StatCard label="Emotional attachment" value={fmt(emoAvg ?? (lastEmo ? Number(lastEmo.emotional_attachment_score) : null), 1, "/10")} sub={emoAvg != null ? "average in range" : lastEmo ? `last: ${formatDate(lastEmo.assessment_date)}` : "not assessed yet"} />
        <StatCard label="Identity attachment" value={fmt(idAvg ?? (lastId ? Number(lastId.identity_attachment_score) : null), 1, "/10")} sub={idAvg != null ? "average in range" : lastId ? `last: ${formatDate(lastId.assessment_date)}` : "not assessed yet"} />
        <StatCard label="Sleep" value={st.avgSleepMinutes == null ? "—" : formatHours(st.avgSleepMinutes)} sub={sleepImpact != null ? `sleep impact ${round(Number(sleepImpact), 0)}/100` : "average per night"} />
        <StatCard label="Functional impact" value={lastFun?.overall_impact == null ? "—" : `${round(Number(lastFun.overall_impact), 0)}/100`} sub={lastFun ? IMPACT_CATEGORY_LABEL[impactCategory(Number(lastFun.overall_impact))!] : "not assessed yet"} />
        <StatCard label="Monitoring level" value={lastSev ? `Level ${lastSev.overall_monitoring_level}` : "—"} sub={lastSev ? LEVELS[lastSev.overall_monitoring_level! - 1].name : "needs more data"} />
      </StatGrid>

      <Section title="Observations" description="Neutral, generated only from your records. Each shows the numbers behind it. Associations are not causes.">
        {insights.length ? (
          <ul className="space-y-3">
            {insights.map((i) => (
              <li key={i.id} className="text-sm">
                <p>{i.text}</p>
                <p className="text-xs text-muted-foreground">{i.evidence}</p>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Not enough data for observations yet" description="Observations appear once there are enough sessions and check-ins in this period and the one before it to compare." />
        )}
        <HowCalculated>
          <p>Changes compare this period with the equally long period before it. A change counts when it is at least 10% (or 0.5 points on a 0–10 scale); otherwise it is described as roughly unchanged. Each observation needs a minimum amount of data and is omitted otherwise.</p>
        </HowCalculated>
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <TimeChart title={`Consumption hours by ${bucket}`} data={daily} series={typeSeries} kind="bar" stacked unit="h" xLabel={xLabel} />
        <TimeChart title="Weekly consumption hours" data={weekly} series={typeSeries} kind="bar" stacked unit="h" xLabel="Week of" />
        <TimeChart title="Monthly consumption hours" data={monthly} series={typeSeries} kind="bar" stacked unit="h" xLabel="Month" />
        <TimeChart
          title="Session duration distribution"
          data={dist}
          series={[{ key: "orgasm", label: "Orgasm", color: SERIES[1] }, { key: "gooning", label: "Gooning", color: SERIES[2] }, { key: "other", label: "Other", color: SERIES[3] }]}
          kind="bar" stacked xLabel="Duration"
        />
        <TimeChart title="Orgasm vs non-orgasm sessions" data={byType} series={[{ key: "sessions", label: "Sessions", color: SERIES[1] }]} kind="bar" xLabel="Type" />
        <TimeChart title="Urge intensity" description="Daily check-in rating and the average of logged urge events." data={urgeData} series={[{ key: "checkin", label: "Check-in", color: SERIES[1] }, { key: "events", label: "Urge events", color: SERIES[2] }]} yMax={10} xLabel={xLabel} />
        <TimeChart title="Intrusive thoughts" data={thoughts} series={[{ key: "intensity", label: "Intensity", color: SERIES[1] }, { key: "frequency", label: "Frequency", color: SERIES[2] }]} yMax={10} xLabel={xLabel} />
        <TimeChart title="Emotional attachment" description="One point per assessment." data={emoSeries} series={[{ key: "score", label: "Emotional attachment", color: SERIES[1] }]} yMax={10} xLabel="Assessment" emptyText="No emotional attachment assessment in this period." />
        <TimeChart title="Identity attachment" description="One point per assessment." data={idSeries} series={[{ key: "score", label: "Identity attachment", color: SERIES[1] }]} yMax={10} xLabel="Assessment" emptyText="No identity assessment in this period." />
        <TimeChart
          title="Dependency indicators" description="Four separate dimensions, one point per assessment."
          data={depSeries}
          series={[{ key: "preoccupation", label: "Preoccupation", color: SERIES[1] }, { key: "reliance", label: "Emotional reliance", color: SERIES[2] }, { key: "reward", label: "Reward comparison", color: SERIES[3] }, { key: "need", label: "Perceived need", color: SERIES[4] }]}
          yMax={10} xLabel="Assessment" emptyText="No dependency assessment in this period."
        />
        <TimeChart title="Functional impact" description="Overall score, one point per assessment." data={funSeries} series={[{ key: "overall", label: "Overall impact", color: SERIES[1] }]} yMax={100} xLabel="Assessment" emptyText="No functional impact assessment in this period." />
      </div>
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Dashboard"} />;
}
