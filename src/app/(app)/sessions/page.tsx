"use client";

import { ClientPage, type PageArgs } from "@/components/client-page";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { BarChart3, Copy, Plus, Search, X } from "lucide-react";
import { deleteSession, duplicateSession, restoreSession } from "@/app/actions/records";
import { pushUndo } from "@/lib/undo";
import { cn } from "@/lib/utils";
import type { SessionInput } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { DeleteButton } from "@/components/delete-button";
import { SessionForm } from "./session-form";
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
    <div className="relative h-2 rounded-full bg-muted" aria-hidden>
      {[6, 12, 18].map((h) => <div key={h} className="absolute top-0 h-full w-px bg-background" style={{ left: `${(h / 24) * 100}%` }} />)}
      {segs.map((s) => <div key={s.id} title={s.title} className="absolute top-0 h-full rounded-full" style={{ left: `${s.left}%`, width: `${s.width}%`, background: s.color }} />)}
    </div>
  );
}

type Filter = "all" | "exceeded" | "no-questionnaire" | "late";

const isLate = (s: Session) => timeToMinutes(s.start_time) >= 22 * 60 || timeToMinutes(s.start_time) < 5 * 60 || timeToMinutes(s.start_time) + s.duration_minutes > 1440;

function toInput(s: Session): SessionInput {
  return {
    session_date: s.session_date, start_time: s.start_time.slice(0, 5), end_time: s.end_time.slice(0, 5), session_type: s.session_type,
    masturbation: s.masturbation, orgasm: s.orgasm, orgasm_count: s.orgasm_count, urge_before: s.urge_before, arousal_before: s.arousal_before,
    intended_duration: s.intended_duration, difficulty_stopping: s.difficulty_stopping, lost_track_of_time: s.lost_track_of_time,
    motivations: s.motivations, motivation_other: s.motivation_other, planned: s.planned, stop_attempts: s.stop_attempts,
    postponed_stopping: s.postponed_stopping, cancelled_plans: s.cancelled_plans, sacrificed_sleep: s.sacrificed_sleep,
    postponed_study_work: s.postponed_study_work, broke_commitment: s.broke_commitment, max_duration: s.max_duration, limit_reflection: s.limit_reflection, notes: s.notes,
  };
}

function Summary({ shown }: { shown: Session[] }) {
  const total = shown.reduce((a, s) => a + s.duration_minutes, 0);
  const withIntent = shown.filter((s) => s.intended_duration != null);
  const over = withIntent.filter((s) => s.duration_minutes > (s.intended_duration as number)).length;
  const items = [
    { label: "Sessions", value: String(shown.length) },
    { label: "Total time", value: formatMinutes(total) },
    { label: "Average", value: shown.length ? formatMinutes(Math.round(total / shown.length)) : "—" },
    { label: "Over intention", value: withIntent.length ? `${over} of ${withIntent.length}` : "—" },
    { label: "Late-night", value: String(shown.filter(isLate).length) },
  ];
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border shadow-card sm:grid-cols-5 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
      {items.map((i) => (
        <div key={i.label} className="bg-card px-4 py-2.5">
          <dt className="text-[11px] font-medium text-muted-foreground">{i.label}</dt>
          <dd className="text-lg font-semibold tabular">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Row({ s, onOpen, today }: { s: Session; onOpen: () => void; today: string }) {
  const [pending, start] = useTransition();
  const over = s.intended_duration != null ? s.duration_minutes - s.intended_duration : null;
  return (
    <li className="group flex items-center gap-2 rounded-lg px-2 transition-colors hover:bg-accent/40">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-left text-sm" aria-label={`Edit session ${shortTime(s.start_time)}–${shortTime(s.end_time)}`}>
        <span className="inline-flex w-28 items-center gap-2 font-medium tabular">
          <span className="size-2.5 shrink-0 rounded-full" style={{ background: SESSION_TYPE_COLOR[s.session_type] }} aria-hidden />
          {shortTime(s.start_time)}–{shortTime(s.end_time)}
        </span>
        <span className="w-14 tabular font-semibold">{formatMinutes(s.duration_minutes)}</span>
        <Badge variant="secondary" className="w-20 justify-center">{SESSION_TYPE_LABEL[s.session_type]}</Badge>
        {over != null ? (
          <span className={cn("rounded-full px-2 py-0.5 text-xs tabular", over > 0 ? "bg-[color:var(--sev-3)]/20 text-foreground" : "bg-muted text-muted-foreground")}>
            {over > 0 ? `+${formatMinutes(over)} over` : "within plan"}
          </span>
        ) : <span className="text-xs text-muted-foreground">no intention</span>}
        {s.motivations.length > 0 && <span className="hidden truncate text-xs text-muted-foreground lg:inline">{s.motivations.map((m) => MOTIVATION_LABEL[m]).join(", ")}</span>}
        {s.notes && <span className="hidden max-w-56 truncate text-xs text-muted-foreground italic xl:inline">“{s.notes}”</span>}
      </button>
      <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity lg:opacity-60 lg:group-hover:opacity-100">
        <Link href={`/sessions/outcome?id=${s.id}`} className={cn("rounded-md px-2 py-1 text-xs hover:bg-muted", s.outcome ? "text-muted-foreground" : "font-medium text-primary")}>
          {s.outcome ? "Feelings" : "+ Feelings"}
        </Link>
        <Button type="button" variant="ghost" size="icon-sm" disabled={pending} aria-label="Duplicate to today" title="Duplicate to today"
          onClick={() => start(async () => {
            const res = await duplicateSession(s.id, today);
            if (!res.ok) return void toast.error(res.error);
            pushUndo("Session copied to today", () => deleteSession(res.data.id));
          })}>
          <Copy aria-hidden />
        </Button>
        <DeleteButton size="icon-sm" what="session" action={deleteSession.bind(null, s.id)} undo={() => restoreSession(s)} />
      </div>
    </li>
  );
}

function Timeline({ sessions, today, tz }: { sessions: Session[]; today: string; tz: string }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState<SessionType | "all">("all");
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<Session | null>(null);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return sessions.filter((s) => {
      if (type !== "all" && s.session_type !== type) return false;
      if (filter === "exceeded" && !(s.intended_duration != null && s.duration_minutes > s.intended_duration)) return false;
      if (filter === "no-questionnaire" && s.outcome) return false;
      if (filter === "late" && !isLate(s)) return false;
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
  const filtered = q || type !== "all" || filter !== "all";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
          <TextInput aria-label="Search notes and motivations" placeholder="Search notes, motivations" className="h-9 w-60 pl-8" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div role="radiogroup" aria-label="Session type" className="inline-flex rounded-lg border bg-card p-0.5">
          {(["all", "orgasm", "gooning", "other"] as const).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={type === t} onClick={() => setType(t)}
              className={cn("inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground", type === t && "bg-primary/10 font-medium text-primary")}>
              {t !== "all" && <span className="size-2 rounded-full" style={{ background: SESSION_TYPE_COLOR[t] }} aria-hidden />}
              {t === "all" ? "All types" : SESSION_TYPE_LABEL[t]}
            </button>
          ))}
        </div>
        <NativeSelect aria-label="Filter" className="h-9 w-56" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
          <option value="all">All sessions</option>
          <option value="exceeded">Over the intended duration</option>
          <option value="late">Late-night (22:00–05:00 or past midnight)</option>
          <option value="no-questionnaire">Without post-session questionnaire</option>
        </NativeSelect>
        {filtered && <Button type="button" variant="ghost" size="sm" onClick={() => { setQ(""); setType("all"); setFilter("all"); }}><X aria-hidden /> Clear filters</Button>}
      </div>

      {sessions.length > 0 && <Summary shown={shown} />}

      {days.length === 0 ? (
        <EmptyState title={sessions.length ? "No sessions match the filters" : "No sessions in this period"} description="Recorded sessions appear here, newest first." action={<LinkButton href="/sessions/new">Record a session</LinkButton>} />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card shadow-card">
          {days.map(([date, list]) => {
            const total = list.reduce((a, s) => a + s.duration_minutes, 0);
            return (
              <section key={date} className="border-b px-2 py-2 last:border-b-0">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-2 pt-1 pb-1.5">
                  <h2 className="w-44 text-sm font-semibold"><Link href={`/planner/day?date=${date}`} className="hover:underline" title="Open this day in the planner">{formatDate(date, "EEE d MMM yyyy")}</Link></h2>
                  <div className="min-w-40 flex-1"><DayStrip sessions={list} /></div>
                  <span className="text-xs text-muted-foreground tabular">{list.length} · {formatMinutes(total)}</span>
                </div>
                <ul>
                  {[...list].sort((a, b) => a.start_time.localeCompare(b.start_time)).map((s) => <Row key={s.id} s={s} today={today} onOpen={() => setEditing(s)} />)}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      <Sheet open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto p-0 sm:max-w-2xl">
          <SheetHeader className="border-b px-5 py-4">
            <SheetTitle>Edit session</SheetTitle>
            {editing && <SheetDescription>{formatDate(editing.session_date, "EEEE d MMMM yyyy")} · <Link className="text-primary hover:underline" href={`/sessions/view?id=${editing.id}`}>open full page</Link></SheetDescription>}
          </SheetHeader>
          <div className="px-5 pb-6">
            {editing && <SessionForm key={editing.id} id={editing.id} initial={toInput(editing)} timezoneNote={`Times are in your timezone (${tz}).`} onSaved={() => setEditing(null)} onCancel={() => setEditing(null)} />}
          </div>
        </SheetContent>
      </Sheet>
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
        eyebrow="Record"
        title="Session tracker"
        description={`Click a session to edit it in place. Times in ${tz}.`}
        actions={
          <>
            <LinkButton href="/sessions/analysis" variant="outline"><BarChart3 aria-hidden /> Orgasm vs gooning</LinkButton>
            <LinkButton href="/sessions/new"><Plus aria-hidden /> Record session</LinkButton>
          </>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span />
        {narrowed ? (
          <span className="inline-flex items-center gap-2 rounded-lg border bg-card px-3 py-1.5 text-sm">
            Showing {exact ? formatDate(exact, "EEE d MMM yyyy") : `${formatDate(bounds.start)} – ${formatDate(bounds.end)}`}
            <Link href="/sessions" className="rounded p-0.5 text-muted-foreground hover:bg-muted" aria-label="Clear date filter"><X className="size-3.5" /></Link>
          </span>
        ) : (
          <RangeTabs current={range} basePath="/sessions" />
        )}
      </div>
      <Timeline sessions={sessions} today={today} tz={tz} />
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Sessions"} />;
}
