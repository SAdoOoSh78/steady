"use client";

import { ClientPage, type PageArgs } from "@/components/client-page";
import Link from "next/link";
import { BarChart3, Pencil, Plus } from "lucide-react";
import { getContext, getEarliestDate, getSessions } from "@/lib/data";
import { formatDate, formatMinutes, parseRange, rangeBounds, shortTime, timeToMinutes } from "@/lib/dates";
import { MOTIVATION_LABEL, SESSION_TYPE_COLOR, SESSION_TYPE_LABEL } from "@/lib/domain";
import type { Session } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { EmptyState, LinkButton, PageHeader, RangeTabs } from "@/components/page";

/** 24-hour strip; sessions that cross midnight wrap to the start of the strip. */
function DayStrip({ sessions }: { sessions: Session[] }) {
  const segs = sessions.flatMap((s) => {
    const a = timeToMinutes(s.start_time);
    const b = a + s.duration_minutes;
    const parts = b <= 1440 ? [[a, b]] : [[a, 1440], [0, b - 1440]];
    return parts.map(([x, y]) => ({ id: s.id + x, left: (x / 1440) * 100, width: Math.max(((y - x) / 1440) * 100, 0.6), color: SESSION_TYPE_COLOR[s.session_type], title: `${SESSION_TYPE_LABEL[s.session_type]} ${shortTime(s.start_time)}–${shortTime(s.end_time)}` }));
  });
  return (
    <div className="relative h-3 rounded-full bg-muted" aria-hidden>
      {[6, 12, 18].map((h) => <div key={h} className="absolute top-0 h-full w-px bg-background" style={{ left: `${(h / 24) * 100}%` }} />)}
      {segs.map((s) => <div key={s.id} title={s.title} className="absolute top-0 h-full rounded-full" style={{ left: `${s.left}%`, width: `${s.width}%`, background: s.color }} />)}
    </div>
  );
}

async function load({ searchParams }: PageArgs) {
  const { today, tz } = await getContext();
  const range = parseRange((await searchParams).range, "30d");
  const earliest = await getEarliestDate();
  const { start, end } = rangeBounds(range, today, earliest);
  const sessions = await getSessions({ from: start, to: end });

  const byDate = new Map<string, Session[]>();
  for (const s of sessions) {
    if (!byDate.has(s.session_date)) byDate.set(s.session_date, []);
    byDate.get(s.session_date)!.push(s);
  }
  const days = [...byDate.entries()];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Session tracker"
        description={`Chronological timeline of recorded sessions. Times in ${tz}.`}
        actions={
          <>
            <LinkButton href="/sessions/analysis" variant="outline"><BarChart3 aria-hidden /> Orgasm vs gooning</LinkButton>
            <LinkButton href="/sessions/new"><Plus aria-hidden /> Record session</LinkButton>
          </>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-3 text-xs text-muted-foreground">
          {(["orgasm", "gooning", "other"] as const).map((t) => (
            <span key={t} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: SESSION_TYPE_COLOR[t] }} />{SESSION_TYPE_LABEL[t]}</span>
          ))}
        </div>
        <RangeTabs current={range} basePath="/sessions" />
      </div>

      {days.length === 0 ? (
        <EmptyState title="No sessions in this period" description="Recorded sessions appear here as a timeline, newest first." action={<LinkButton href="/sessions/new">Record a session</LinkButton>} />
      ) : (
        <ol className="space-y-4">
          {days.map(([date, list]) => {
            const total = list.reduce((a, s) => a + s.duration_minutes, 0);
            return (
              <li key={date} className="rounded-xl border bg-card p-4">
                <div className="mb-3 flex items-baseline justify-between gap-2">
                  <h2 className="font-medium">{formatDate(date, "EEEE d MMM yyyy")}</h2>
                  <span className="text-sm text-muted-foreground tabular">{list.length} session{list.length > 1 ? "s" : ""} · {formatMinutes(total)}</span>
                </div>
                <DayStrip sessions={list} />
                <div className="mt-1 flex justify-between text-[10px] text-muted-foreground"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
                <ul className="mt-3 divide-y">
                  {[...list].sort((a, b) => a.start_time.localeCompare(b.start_time)).map((s) => {
                    const over = s.intended_duration != null ? s.duration_minutes - s.intended_duration : null;
                    return (
                      <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm">
                        <span className="inline-flex items-center gap-2 font-medium tabular">
                          <span className="size-2.5 rounded-sm" style={{ background: SESSION_TYPE_COLOR[s.session_type] }} aria-hidden />
                          {shortTime(s.start_time)}–{shortTime(s.end_time)}
                        </span>
                        <span className="tabular">{formatMinutes(s.duration_minutes)}</span>
                        <Badge variant="secondary">{SESSION_TYPE_LABEL[s.session_type]}</Badge>
                        <span className="text-muted-foreground">{s.orgasm ? `Orgasm${s.orgasm_count ? ` ×${s.orgasm_count}` : ""}` : "No orgasm"}</span>
                        {s.intended_duration != null && (
                          <span className="text-muted-foreground tabular">
                            intended {formatMinutes(s.intended_duration)}{over != null && over > 0 ? ` · over by ${formatMinutes(over)}` : " · within"}
                          </span>
                        )}
                        {s.motivations.length > 0 && <span className="hidden text-xs text-muted-foreground md:inline">{s.motivations.map((m) => MOTIVATION_LABEL[m]).join(", ")}</span>}
                        <span className="ml-auto flex items-center gap-2">
                          {!s.outcome && <Link href={`/sessions/outcome?id=${s.id}`} className="text-xs text-primary hover:underline">Questionnaire</Link>}
                          <Link href={`/sessions/view?id=${s.id}`} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted" aria-label="Edit session"><Pencil className="size-4" /></Link>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Sessions"} />;
}
