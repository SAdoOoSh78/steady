"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CalendarCheck, CircleCheck, Plus, SlidersHorizontal, Zap } from "lucide-react";
import { savePreferences } from "@/app/actions/planner";
import { TimeChart, type Granularity, type SeriesDef } from "@/components/charts";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { EmptyState, HowCalculated, LinkButton, PageHeader, RangeTabs, Section, StatCard } from "@/components/page";
import { cn } from "@/lib/utils";
import { sessionsHref } from "@/lib/chart-links";
import { formatDate, formatMinutes, type ISODate, type RangeKey } from "@/lib/dates";
import type { Insight } from "@/lib/analytics/insights";

type Row = Record<string, string | number | null>;

const GROUPS: { key: string; label: string; href: string; cards: string[] }[] = [
  { key: "consumption", label: "Consumption", href: "/sessions", cards: ["month", "sessions", "avg", "longest", "orgasm", "gooning"] },
  { key: "mind", label: "Urges and thoughts", href: "/urges", cards: ["urge", "intrusive"] },
  { key: "attachment", label: "Attachment, control and impact", href: "/assessment", cards: ["severity", "screening", "control", "stopping", "functional", "emotional", "identity", "reliance"] },
  { key: "routine", label: "Routine and sleep", href: "/planner/week", cards: ["adherence", "planned", "sleep"] },
];
const HERO = ["today", "week"];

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
        eyebrow="Overview"
        title="Dashboard"
        description="Every tile and chart opens the records behind it. Only recorded data is used; days without records are not treated as zero."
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
        <span className="text-sm text-muted-foreground">{formatDate(start)} – {formatDate(end)}</span>
        <RangeTabs current={range} basePath="/dashboard" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.filter((c) => HERO.includes(c.key) && show(`card:${c.key}`)).map((c) => (
          <StatCard key={c.key} label={c.label} value={c.value} sub={c.sub} href={c.href} how={c.how} className="bg-gradient-to-br from-primary/[0.06] to-transparent" />
        ))}
        <Link href="/checkin" className={cn("flex flex-col justify-between rounded-xl border p-4 shadow-card transition-colors hover:border-primary/40", todayCheckin ? "bg-card" : "border-primary/40 bg-primary/[0.06]")}>
          <span className="text-xs font-medium text-muted-foreground">Today&apos;s check-in</span>
          <span className="mt-1.5 flex items-center gap-2 text-lg font-semibold">
            {todayCheckin ? <><CircleCheck className="size-5 text-[color:var(--status-good)]" aria-hidden /> Done</> : <><CalendarCheck className="size-5 text-primary" aria-hidden /> Not done yet</>}
          </span>
          <span className="mt-1 text-xs text-muted-foreground">{todayCheckin ? "Tap to review or change it" : "About 2–4 minutes, one tap per answer"}</span>
        </Link>
        <div className="flex flex-col justify-between rounded-xl border bg-card p-4 shadow-card">
          <span className="text-xs font-medium text-muted-foreground">Planner</span>
          {routine.unrecorded > 0 ? (
            <Link href="/planner/day" className="mt-1.5 text-lg font-semibold text-primary hover:underline">{routine.unrecorded} block{routine.unrecorded === 1 ? "" : "s"} need a status</Link>
          ) : <span className="mt-1.5 text-lg font-semibold">Up to date</span>}
          <span className="mt-1 text-xs text-muted-foreground">{routine.displaced > 0 ? `${formatMinutes(routine.displaced)} displaced by consumption in this period` : "No planned time displaced in this period"}</span>
        </div>
      </div>

      {GROUPS.map((g) => {
        const list = g.cards.map((k) => cards.find((c) => c.key === k)).filter((c): c is CardDef => !!c && show(`card:${c.key}`));
        if (!list.length) return null;
        return (
          <section key={g.key} className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{g.label}</h2>
              <Link href={g.href} className="text-xs text-primary hover:underline">Open</Link>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
              {list.map((c) => <StatCard key={c.key} label={c.label} value={c.value} sub={c.sub} href={c.href} how={c.how} />)}
            </div>
          </section>
        );
      })}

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
