"use client";

import { ClientPage, type PageArgs } from "@/components/client-page";
import Link from "next/link";
import { Pencil, Plus } from "lucide-react";
import { getCheckins, getContext, getEarliestDate, getSessions, getThoughts, getUrges } from "@/lib/data";
import { bucketFor, dateOfTimestamp, formatTimestamp, hourOfTimestamp, parseRange, rangeBounds } from "@/lib/dates";
import { averageSeries, consumptionSeries } from "@/lib/analytics/consumption";
import { mean, pct, round } from "@/lib/analytics/stats";
import { SERIES, TRIGGER_LABEL, TRIGGERS } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { TimeChart } from "@/components/charts";
import { EmptyState, fmt, LinkButton, PageHeader, RangeTabs, Section, StatCard, StatGrid } from "@/components/page";

async function load({ searchParams }: PageArgs) {
  const sp = await searchParams;
  const tab = sp.tab === "thoughts" ? "thoughts" : "urges";
  const { tz, today } = await getContext();
  const range = parseRange(sp.range, "30d");
  const [allUrges, allThoughts, sessions, checkins, earliest] = await Promise.all([getUrges(), getThoughts(), getSessions(), getCheckins(), getEarliestDate()]);
  const { start, end } = rangeBounds(range, today, earliest);
  const bucket = bucketFor(start, end);
  const inR = (iso: string) => { const d = dateOfTimestamp(iso, tz); return d >= start && d <= end; };
  const urges = allUrges.filter((u) => inR(u.occurred_at));
  const thoughts = allThoughts.filter((t) => inR(t.occurred_at));
  const xLabel = bucket === "day" ? "Day" : bucket === "week" ? "Week of" : "Month";

  const triggerCounts = TRIGGERS.map((t) => ({
    label: t.label,
    urges: urges.filter((u) => u.trigger_categories.includes(t.value)).length,
    avg: round(mean(urges.filter((u) => u.trigger_categories.includes(t.value)).map((u) => u.intensity)), 1),
  })).filter((t) => t.urges > 0).sort((a, b) => b.urges - a.urges);

  const byHour = Array.from({ length: 24 }, (_, h) => ({ label: String(h).padStart(2, "0"), urges: urges.filter((u) => hourOfTimestamp(u.occurred_at, tz) === h).length }));
  const urgeSeries = averageSeries(urges.map((u) => ({ d: dateOfTimestamp(u.occurred_at, tz), i: u.intensity })), (x) => x.d, { intensity: (x) => x.i }, start, end, bucket);

  // Thought intensity (records + check-ins) vs consumption: two aligned charts, one scale each.
  const thoughtRecords = averageSeries(thoughts.map((t) => ({ d: dateOfTimestamp(t.occurred_at, tz), i: t.intensity })), (x) => x.d, { records: (x) => x.i }, start, end, bucket);
  const thoughtCheckins = averageSeries(checkins, (c) => c.checkin_date, { checkin: (c) => c.intrusive_thought_score }, start, end, bucket);
  const thoughtData = thoughtRecords.map((p, i) => ({ ...p, checkin: thoughtCheckins[i].checkin }));
  const consumption = consumptionSeries(sessions, start, end, bucket).map((p) => ({ key: p.key, label: p.label, hours: p.hours }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Urges & intrusive thoughts"
        description="What happens outside sessions: urges, their triggers and outcomes, and thoughts that come up during the day."
        actions={
          <>
            <LinkButton href="/urges/urge/new"><Plus aria-hidden /> Urge</LinkButton>
            <LinkButton href="/urges/thought/new" variant="outline"><Plus aria-hidden /> Thought</LinkButton>
          </>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" className="inline-flex gap-1 rounded-lg border bg-card p-1">
          {(["urges", "thoughts"] as const).map((t) => (
            <Link key={t} role="tab" aria-selected={tab === t} href={{ pathname: "/urges", query: { tab: t, range } }} className={cn("rounded-md px-3 py-1 text-sm text-muted-foreground", tab === t && "bg-muted font-medium text-foreground")}>
              {t === "urges" ? "Urges" : "Intrusive thoughts"}
            </Link>
          ))}
        </div>
        <RangeTabs current={range} basePath="/urges" extra={{ tab }} />
      </div>

      {tab === "urges" ? (
        <>
          <StatGrid>
            <StatCard label="Urges logged" value={urges.length} />
            <StatCard label="Average intensity" value={fmt(mean(urges.map((u) => u.intensity)), 1, "/10")} />
            <StatCard label="Resisted" value={urges.length ? `${round(pct(urges.filter((u) => u.resisted).length, urges.length), 0)}%` : "—"} sub={`${urges.filter((u) => u.resisted).length} of ${urges.length}`} />
            <StatCard label="Led to consumption" value={urges.length ? `${round(pct(urges.filter((u) => u.resulted_in_consumption).length, urges.length), 0)}%` : "—"} sub={`${urges.filter((u) => u.resulted_in_consumption).length} of ${urges.length}`} />
            <StatCard label="Attention redirected" value={urges.filter((u) => u.redirected_attention).length} sub="times" />
          </StatGrid>
          <div className="grid gap-4 lg:grid-cols-2">
            <TimeChart title="Most frequent triggers" description="Number of urges per trigger (an urge can have several)." data={triggerCounts} series={[{ key: "urges", label: "Urges", color: SERIES[1] }]} kind="bar" xLabel="Trigger" height={260} />
            <TimeChart title="Urge intensity over time" data={urgeSeries} series={[{ key: "intensity", label: "Average intensity", color: SERIES[1] }]} yMax={10} xLabel={xLabel} />
            <TimeChart title="Time of day" description={`Urges by hour (${tz}).`} data={byHour} series={[{ key: "urges", label: "Urges", color: SERIES[1] }]} kind="bar" xLabel="Hour" />
          </div>
          <Section title="Logged urges">
            {urges.length ? (
              <ul className="divide-y">
                {urges.map((u) => (
                  <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm">
                    <span className="tabular">{formatTimestamp(u.occurred_at, tz)}</span>
                    <span className="font-medium tabular">{u.intensity}/10</span>
                    <span className="text-muted-foreground">{u.trigger_categories.map((t) => TRIGGER_LABEL[t]).join(", ") || "no trigger"}</span>
                    <span className="text-xs text-muted-foreground">{u.resulted_in_consumption ? "led to consumption" : u.resisted ? "resisted" : ""}</span>
                    <Link href={`/urges/urge/view?id=${u.id}`} className="ml-auto rounded-md p-1.5 text-muted-foreground hover:bg-muted" aria-label="Edit"><Pencil className="size-4" /></Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No urges logged in this period" action={<LinkButton href="/urges/urge/new" size="sm">Log an urge</LinkButton>} />
            )}
          </Section>
        </>
      ) : (
        <>
          <StatGrid>
            <StatCard label="Thought records" value={thoughts.length} />
            <StatCard label="Average intensity" value={fmt(mean(thoughts.map((t) => t.intensity)), 1, "/10")} sub="thought records" />
            <StatCard label="Concentration interference" value={fmt(mean(thoughts.map((t) => t.concentration_interference)), 1, "/10")} />
            <StatCard label="Difficulty redirecting" value={fmt(mean(thoughts.map((t) => t.redirection_difficulty)), 1, "/10")} />
            <StatCard label="Led to an urge" value={thoughts.filter((t) => t.led_to_urge).length} sub={`of ${thoughts.length}`} />
          </StatGrid>
          <div className="grid gap-4 lg:grid-cols-2">
            <TimeChart title="Thought intensity" description="From thought records and daily check-ins (0–10)." data={thoughtData} series={[{ key: "records", label: "Thought records", color: SERIES[1] }, { key: "checkin", label: "Check-in", color: SERIES[2] }]} yMax={10} xLabel={xLabel} />
            <TimeChart title="Actual consumption" description="Same periods, for comparison with the chart beside it." data={consumption} series={[{ key: "hours", label: "Hours", color: SERIES[3] }]} kind="bar" unit="h" xLabel={xLabel} />
          </div>
          <Section title="Thought records">
            {thoughts.length ? (
              <ul className="divide-y">
                {thoughts.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm">
                    <span className="tabular">{formatTimestamp(t.occurred_at, tz)}</span>
                    <span className="font-medium tabular">{t.intensity}/10</span>
                    {t.frequency != null && <span className="text-muted-foreground">×{t.frequency}</span>}
                    <span className="text-muted-foreground">{t.context ?? ""}</span>
                    {t.led_to_urge && <span className="text-xs text-muted-foreground">led to urge</span>}
                    <Link href={`/urges/thought/view?id=${t.id}`} className="ml-auto rounded-md p-1.5 text-muted-foreground hover:bg-muted" aria-label="Edit"><Pencil className="size-4" /></Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No thought records in this period" action={<LinkButton href="/urges/thought/new" size="sm">Log a thought</LinkButton>} />
            )}
          </Section>
        </>
      )}
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Urges & thoughts"} />;
}
