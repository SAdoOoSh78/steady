"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CalendarCheck, CircleCheck, Plus, SlidersHorizontal, Zap } from "lucide-react";
import { savePreferences } from "@/app/actions/planner";
import { TimeChart, type Granularity, type SeriesDef } from "@/components/charts";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { EmptyState, HowCalculated, LinkButton, PageHeader, RangeTabs, Section, StatCard, StatGrid } from "@/components/page";
import { sessionsHref } from "@/lib/chart-links";
import { formatDate, formatMinutes, type ISODate, type RangeKey } from "@/lib/dates";
import type { Insight } from "@/lib/analytics/insights";

type Row = Record<string, string | number | null>;

export interface CardDef {
  key: string;
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  href?: string;
  how?: string;
}

export interface ChartDef {
  key: string;
  title: string;
  description?: string;
  kind?: "line" | "bar";
  stacked?: boolean;
  unit?: string;
  yMax?: number;
  xLabel?: string;
  data: Row[];
  series: SeriesDef[];
  variants?: Partial<Record<Granularity, Row[]>>;
  defaultGranularity?: Granularity;
  emptyText?: string;
  /** Clicking a point opens the sessions in that bucket. */
  clickToSessions?: boolean;
  gran?: Granularity;
}

export function Dashboard({ range, start, end, cards, charts, hidden: initialHidden, insights, todayCheckin, initialMissing, routine }: {
  range: RangeKey;
  start: ISODate;
  end: ISODate;
  cards: CardDef[];
  charts: ChartDef[];
  hidden: string[];
  insights: Insight[];
  todayCheckin: boolean;
  initialMissing: { href: string; label: string }[];
  routine: { unrecorded: number; displaced: number };
}) {
  const router = useRouter();
  const [hidden, setHidden] = useState<string[]>(initialHidden);
  const [customising, setCustomising] = useState(false);
  const toggle = (key: string) => {
    const next = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key];
    setHidden(next);
    void savePreferences({ dashboard_hidden: next });
  };
  const show = (key: string) => !hidden.includes(key);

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
            <Button variant="ghost" onClick={() => setCustomising(true)}><SlidersHorizontal aria-hidden /> Customise</Button>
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
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {todayCheckin ? (
            <span className="inline-flex items-center gap-1.5 text-muted-foreground"><CircleCheck className="size-4 text-[color:var(--status-good)]" aria-hidden /> Today&apos;s check-in done</span>
          ) : (
            <Link href="/checkin" className="text-primary hover:underline">Today&apos;s check-in is not done yet</Link>
          )}
          {routine.unrecorded > 0 && <Link href="/planner/day" className="text-primary hover:underline">{routine.unrecorded} planned block(s) need a status</Link>}
          {routine.displaced > 0 && <span className="text-muted-foreground">{formatMinutes(routine.displaced)} of planned time displaced by consumption in this period</span>}
        </div>
        <RangeTabs current={range} basePath="/dashboard" />
      </div>

      <StatGrid>
        {cards.filter((c) => show(`card:${c.key}`)).map((c) => <StatCard key={c.key} label={c.label} value={c.value} sub={c.sub} href={c.href} how={c.how} />)}
      </StatGrid>

      {show("insights") && (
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
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {charts.filter((c) => show(`chart:${c.key}`)).map((c) => (
          <TimeChart
            key={c.key}
            title={c.title}
            description={c.description}
            data={c.data}
            series={c.series}
            kind={c.kind}
            stacked={c.stacked}
            unit={c.unit}
            yMax={c.yMax}
            xLabel={c.xLabel}
            emptyText={c.emptyText}
            variants={c.variants}
            defaultGranularity={c.defaultGranularity}
            clickHint={c.clickToSessions ? "Click to open the sessions" : undefined}
            onPointClick={c.clickToSessions ? (row, g) => {
              const key = String(row.key ?? "");
              if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return;
              router.push(sessionsHref(key, g ?? c.gran ?? "day"));
            } : undefined}
          />
        ))}
      </div>

      <Dialog open={customising} onOpenChange={setCustomising}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Customise the dashboard</DialogTitle>
            <DialogDescription>Choose what appears. Changes save automatically.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-5 sm:grid-cols-2">
            <fieldset className="space-y-1.5">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">Cards</legend>
              {cards.map((c) => (
                <label key={c.key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={show(`card:${c.key}`)} onChange={() => toggle(`card:${c.key}`)} /> {c.label}</label>
              ))}
            </fieldset>
            <fieldset className="space-y-1.5">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">Charts</legend>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={show("insights")} onChange={() => toggle("insights")} /> Observations</label>
              {charts.map((c) => (
                <label key={c.key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={show(`chart:${c.key}`)} onChange={() => toggle(`chart:${c.key}`)} /> {c.title}</label>
              ))}
            </fieldset>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
