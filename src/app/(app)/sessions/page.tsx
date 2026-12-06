"use client";

import { ClientPage, type PageArgs } from "@/components/client-page";
import Link from "next/link";
import { useMemo, useState } from "react";
import { BarChart3, Pencil, Plus, Search, X } from "lucide-react";
import { getContext, getEarliestDate, getSessions } from "@/lib/data";
import { formatDate, formatMinutes, isISODate, parseRange, rangeBounds, shortTime, timeToMinutes } from "@/lib/dates";
import { MOTIVATION_LABEL, SESSION_TYPE_COLOR, SESSION_TYPE_LABEL } from "@/lib/domain";
import type { Session, SessionType } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { EmptyState, LinkButton, PageHeader, RangeTabs } from "@/components/page";
import { NativeSelect, TextInput } from "@/components/form-controls";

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

type Filter = "all" | "exceeded" | "no-questionnaire" | "late";

function Timeline({ sessions }: { sessions: Session[] }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState<SessionType | "all">("all");
  const [filter, setFilter] = useState<Filter>("all");

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return sessions.filter((s) => {
      if (type !== "all" && s.session_type !== type) return false;
      if (filter === "exceeded" && !(s.intended_duration != null && s.duration_minutes > s.intended_duration)) return false;
      if (filter === "no-questionnaire" && s.outcome) return false;
      if (filter === "late" && !(timeToMinutes(s.start_time) >= 22 * 60 || timeToMinutes(s.start_time) < 5 * 60 || timeToMinutes(s.start_time) + s.duration_minutes > 1440)) return false;
      if (needle) {
        const hay = `${s.notes ?? ""} ${s.limit_reflection ?? ""} ${s.motivations.map((m) => MOTIVATION_LABEL[m]).join(" ")} ${SESSION_TYPE_LABEL[s.session_type]}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [sessions, q, type, filter]);

  const byDate = new Map<string, Session[]>();
  for (const s of shown) {
    if (!byDate.has(s.session_date)) byDate.set(s.session_date, []);
    byDate.get(s.session_date)!.push(s);
  }
  const days = [...byDate.entries()];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
          <TextInput aria-label="Search notes and motivations" placeholder="Search notes, motivations" className="h-9 w-60 pl-8" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <NativeSelect aria-label="Session type" className="h-9 w-40" value={type} onChange={(e) => setType(e.target.value as SessionType | "all")}>
          <option value="all">All types</option>
          {(["orgasm", "gooning", "other"] as const).map((t) => <option key={t} value={t}>{SESSION_TYPE_LABEL[t]}</option>)}
        </NativeSelect>
        <NativeSelect aria-label="Filter" className="h-9 w-56" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
          <option value="all">All sessions</option>
          <option value="exceeded">Over the intended duration</option>
          <option value="late">Late-night (22:00–05:00 or past midnight)</option>
          <option value="no-questionnaire">Without post-session questionnaire</option>
        </NativeSelect>
        <span className="text-xs text-muted-foreground">{shown.length} of {sessions.length}</span>
      </div>

      {days.length === 0 ? (
        <EmptyState title={sessions.length ? "No sessions match the filters" : "No sessions in this period"} description="Recorded sessions appear here as a timeline, newest first." action={<LinkButton href="/sessions/new">Record a session</LinkButton>} />
      ) : (
        <ol className="space-y-4">
          {days.map(([date, list]) => {
            const total = list.reduce((a, s) => a + s.duration_minutes, 0);
            return (
              <li key={date} className="rounded-xl border bg-card p-4">
                <div className="mb-3 flex items-baseline justify-between gap-2">
                  <h2 className="font-medium"><Link href={`/planner/day?date=${date}`} className="hover:underline" title="Open this day in the planner">{formatDate(date, "EEEE d MMM yyyy")}</Link></h2>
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
                          <span className={over != null && over > 0 ? "tabular" : "text-muted-foreground tabular"}>
                            intended {formatMinutes(s.intended_duration)}{over != null && over > 0 ? ` · over by ${formatMinutes(over)}` : " · within"}
                          </span>
                        )}
                        {s.motivations.length > 0 && <span className="hidden text-xs text-muted-foreground md:inline">{s.motivations.map((m) => MOTIVATION_LABEL[m]).join(", ")}</span>}
                        <span className="ml-auto flex items-center gap-2">
                          <Link href={`/sessions/outcome?id=${s.id}`} className="text-xs text-primary hover:underline">{s.outcome ? "Feelings" : "Add feelings"}</Link>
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

async function load({ searchParams }: PageArgs) {
  const sp = await searchParams;
  const { today, tz } = await getContext();
  const range = parseRange(sp.range, "30d");
  const earliest = await getEarliestDate();
  const exact = isISODate(sp.date) ? sp.date : null;
  const from = isISODate(sp.from) ? sp.from : null;
  const to = isISODate(sp.to) ? sp.to : null;
  const bounds = exact ? { start: exact, end: exact } : from && to ? { start: from, end: to } : rangeBounds(range, today, earliest);
  const sessions = await getSessions({ from: bounds.start, to: bounds.end });
  const narrowed = !!(exact || (from && to));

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
        {narrowed ? (
          <span className="inline-flex items-center gap-2 rounded-lg border bg-card px-3 py-1.5 text-sm">
            Showing {exact ? formatDate(exact, "EEE d MMM yyyy") : `${formatDate(bounds.start)} – ${formatDate(bounds.end)}`}
            <Link href="/sessions" className="rounded p-0.5 text-muted-foreground hover:bg-muted" aria-label="Clear date filter"><X className="size-3.5" /></Link>
          </span>
        ) : (
          <RangeTabs current={range} basePath="/sessions" />
        )}
      </div>
      <Timeline sessions={sessions} />
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Sessions"} />;
}
