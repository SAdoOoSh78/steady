"use client";

// The interactive routine calendar (section 16). Times are shown in the user's own timezone
// (not the browser's): FullCalendar runs in "UTC" with wall-clock times, which are converted
// to and from real instants with the user's timezone.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import FullCalendar from "@fullcalendar/react";
import type { DatesSetArg, EventClickArg, EventContentArg, EventDropArg, EventInput, DateSelectArg } from "@fullcalendar/core";
import timeGridPlugin from "@fullcalendar/timegrid";
import dayGridPlugin from "@fullcalendar/daygrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin, { type EventResizeDoneArg, type DateClickArg } from "@fullcalendar/interaction";
import { AlertTriangle, Check, ChevronLeft, ChevronRight, CopyPlus, Plus, Search, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/form-controls";
import { ensureOccurrences, moveActivity, restoreActivity, copyDay, skipDay } from "@/app/actions/planner";
import { getActivities, getRules, getSessions, getTemplates } from "@/lib/data";
import { addDays, formatDate, formatMinutes, type ISODate } from "@/lib/dates";
import { ACTIVITY_STATUS_LABEL, CATEGORY_GROUP_COLOR, SESSION_TYPE_LABEL } from "@/lib/domain";
import { findConflicts, groupOf } from "@/lib/planner/conflicts";
import { fromWall, toWall } from "@/lib/planner/recurrence";
import { sessionInterval } from "@/lib/planner/summary";
import { useDataVersion } from "@/lib/refresh";
import { pushUndo, undoLast } from "@/lib/undo";
import { cn } from "@/lib/utils";
import type { Activity, ActivityCategory, RecurringRule, Session, Template, UserPreferences } from "@/lib/types";
import { ActivityDialog, type DialogTarget } from "./activity-dialog";

export type PlannerView = "timeGridDay" | "timeGridThreeDay" | "timeGridWeek" | "dayGridMonth" | "listWeek";

const VIEW_LABEL: Record<PlannerView, string> = {
  timeGridDay: "Day",
  timeGridThreeDay: "3 days",
  timeGridWeek: "Week",
  dayGridMonth: "Month",
  listWeek: "List",
};

const pad = (n: number) => String(n).padStart(2, "0");
/** FullCalendar Date (UTC fields = wall clock) -> "YYYY-MM-DDTHH:mm". */
const wallOf = (d: Date) => d.toISOString().slice(0, 16);

export interface PlannerRange {
  start: ISODate;
  /** inclusive */
  end: ISODate;
  view: PlannerView;
}

interface Props {
  tz: string;
  today: ISODate;
  prefs: UserPreferences;
  categories: ActivityCategory[];
  initialView: PlannerView;
  initialDate?: ISODate;
  views: PlannerView[];
  onRangeChange?: (r: PlannerRange) => void;
  height?: string;
}

export function PlannerCalendar({ tz, today, prefs, categories, initialView, initialDate, views, onRangeChange, height = "74vh" }: Props) {
  const router = useRouter();
  const ref = useRef<FullCalendar>(null);
  const version = useDataVersion();
  const [range, setRange] = useState<PlannerRange | null>(null);
  const [title, setTitle] = useState("");
  const [activities, setActivities] = useState<Activity[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [rules, setRules] = useState<RecurringRule[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [target, setTarget] = useState<DialogTarget | null>(null);
  const [query, setQuery] = useState("");
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [copyTo, setCopyTo] = useState<string>("");
  const cats = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  // ---- data ---------------------------------------------------------------
  useEffect(() => {
    if (!range) return;
    let alive = true;
    const key = `${range.start}|${range.end}|${version}`;
    (async () => {
      await ensureOccurrences(addDays(range.start, -1), range.end);
      const fromIso = fromWall(`${addDays(range.start, -1)}T00:00`, tz);
      const toIso = fromWall(`${addDays(range.end, 2)}T00:00`, tz);
      const [a, s, r, t] = await Promise.all([getActivities({ fromIso, toIso }), getSessions({ from: addDays(range.start, -1), to: range.end }), getRules(), getTemplates("activity")]);
      if (!alive) return;
      setActivities(a);
      setSessions(s);
      setRules(r);
      setTemplates(t);
    })()
      .catch((e: unknown) => toast.error(e instanceof Error ? e.message : "Could not load the planner"))
      .finally(() => alive && setLoadedKey(key));
    return () => { alive = false; };
  }, [range, version, tz]);

  // Ctrl/Cmd+Z undoes the latest planner change.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        void undoLast();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const loading = !!range && loadedKey !== `${range.start}|${range.end}|${version}`;
  const visible = useMemo(() => activities.filter((a) => !a.hidden), [activities]);

  const conflictIds = useMemo(() => {
    const ids = new Set<string>();
    for (const a of visible) {
      if (a.kind !== "femdom_planned" || a.status !== "planned") continue;
      if (findConflicts(a, visible, cats, prefs, tz).some((c) => c.severity === "warning")) ids.add(a.id);
    }
    return ids;
  }, [visible, cats, prefs, tz]);

  const events = useMemo<EventInput[]>(() => {
    const q = query.trim().toLowerCase();
    const match = (s: string) => !q || s.toLowerCase().includes(q);
    const out: EventInput[] = [];
    for (const a of visible) {
      const cat = a.category_id ? cats.get(a.category_id) : undefined;
      if (!match(`${a.title} ${cat?.name ?? ""} ${a.description ?? ""}`)) continue;
      const color = cat?.color ?? CATEGORY_GROUP_COLOR[groupOf(a, cats)];
      out.push({
        id: a.id,
        title: a.title,
        start: toWall(a.start_datetime, tz),
        end: toWall(a.end_datetime, tz),
        editable: a.status !== "rescheduled",
        classNames: [
          "st-event",
          a.kind !== "regular" ? "st-femdom" : "",
          a.status === "completed" ? "st-done" : "",
          a.status === "skipped" || a.status === "rescheduled" ? "st-skipped" : "",
          conflictIds.has(a.id) ? "st-conflict" : "",
        ].filter(Boolean),
        extendedProps: { activity: a, color, category: cat?.name ?? null },
      });
    }
    for (const s of sessions) {
      if (!match(`recorded session ${SESSION_TYPE_LABEL[s.session_type]}`)) continue;
      const iv = sessionInterval(s, tz);
      out.push({
        id: `session:${s.id}`,
        title: `Recorded session · ${SESSION_TYPE_LABEL[s.session_type]}`,
        start: toWall(iv.start, tz),
        end: toWall(iv.end, tz),
        editable: false,
        classNames: ["st-event", "st-session"],
        extendedProps: { session: s, color: CATEGORY_GROUP_COLOR.femdom },
      });
    }
    // Protected sleep window and preferred focus window as background shading.
    if (range && !q) {
      for (let d = addDays(range.start, -1); d <= range.end; d = addDays(d, 1)) {
        const bed = prefs.target_bedtime.slice(0, 5);
        const wake = prefs.target_wake.slice(0, 5);
        const bedDate = bed < "12:00" ? addDays(d, 1) : d;
        out.push({ start: `${bedDate}T${bed}`, end: `${addDays(d, 1)}T${wake}`, display: "background", classNames: ["st-sleep-window"], groupId: "sleep" });
        out.push({ start: `${d}T${prefs.focus_start.slice(0, 5)}`, end: `${d}T${prefs.focus_end.slice(0, 5)}`, display: "background", classNames: ["st-focus-window"], groupId: "focus" });
      }
    }
    return out;
  }, [visible, sessions, cats, tz, conflictIds, query, range, prefs]);

  // ---- interactions -------------------------------------------------------
  const onDatesSet = useCallback((arg: DatesSetArg) => {
    const start = arg.start.toISOString().slice(0, 10);
    const end = addDays(arg.end.toISOString().slice(0, 10), -1);
    const r = { start, end, view: arg.view.type as PlannerView };
    // The day view runs past midnight (to 02:00), so FullCalendar's own title spans two dates.
    const span = arg.view.type === "timeGridDay" ? 1 : arg.view.type === "timeGridThreeDay" ? 3 : arg.view.type === "timeGridWeek" ? 7 : 0;
    const last = span ? addDays(start, span - 1) : null;
    setTitle(span === 1 ? formatDate(start, "EEEE d MMMM yyyy")
      : last ? `${formatDate(start, start.slice(0, 4) === last.slice(0, 4) ? "d MMM" : "d MMM yyyy")} – ${formatDate(last, "d MMM yyyy")}`
      : arg.view.title);
    setRange((prev) => (prev && prev.start === r.start && prev.end === r.end && prev.view === r.view ? prev : r));
    onRangeChange?.(r);
    setCopyTo(addDays(start, 1));
  }, [onRangeChange]);

  const persistMove = async (id: string, start: Date, end: Date | null, revert: () => void, label: string) => {
    const a = activities.find((x) => x.id === id);
    if (!a || !end) return revert();
    const res = await moveActivity(id, fromWall(wallOf(start), tz), fromWall(wallOf(end), tz));
    if (!res.ok) {
      revert();
      return void toast.error(res.error);
    }
    pushUndo(label, () => restoreActivity(a));
  };

  const onDrop = (arg: EventDropArg) => void persistMove(arg.event.id, arg.event.start!, arg.event.end, arg.revert, `Moved "${arg.event.title}"${arg.event.extendedProps.activity?.recurrence_rule_id ? " (this occurrence only)" : ""}`);
  const onResize = (arg: EventResizeDoneArg) => void persistMove(arg.event.id, arg.event.start!, arg.event.end, arg.revert, `Changed duration of "${arg.event.title}"`);

  const onSelect = (arg: DateSelectArg) => {
    ref.current?.getApi().unselect();
    let startW = wallOf(arg.start);
    let endW = wallOf(arg.end);
    if (arg.allDay) {
      startW = `${arg.startStr.slice(0, 10)}T09:00`;
      endW = `${arg.startStr.slice(0, 10)}T10:00`;
    } else if (arg.end.getTime() - arg.start.getTime() <= 30 * 60000) {
      endW = wallOf(new Date(arg.start.getTime() + 60 * 60000));
    }
    setTarget({ mode: "create", startLocal: startW, endLocal: endW });
  };

  const onDateClick = (arg: DateClickArg) => {
    if (arg.view.type === "dayGridMonth") ref.current?.getApi().changeView("timeGridDay", arg.dateStr.slice(0, 10));
  };

  const onEventClick = (arg: EventClickArg) => {
    arg.jsEvent.preventDefault();
    const { activity, session } = arg.event.extendedProps as { activity?: Activity; session?: Session };
    if (session) return router.push(`/sessions/view?id=${session.id}`);
    if (activity) setTarget({ mode: "edit", activity });
  };

  const api = () => ref.current?.getApi();
  const others = useMemo(() => visible, [visible]);
  const viewType = range?.view ?? initialView;
  const dayStart = prefs.planner_day_start.slice(0, 5) + ":00";
  const dayEnd = `${pad(prefs.planner_day_end_hour)}:00:00`;

  const addNow = () => {
    const base = range?.view === "timeGridDay" ? range.start : today;
    setTarget({ mode: "create", startLocal: `${base}T${pad(Math.min(22, new Date().getHours() + 1))}:00`, endLocal: `${base}T${pad(Math.min(23, new Date().getHours() + 2))}:00` });
  };

  const doCopyDay = async () => {
    if (!range || !copyTo) return;
    const res = await copyDay(range.start, copyTo);
    if (!res.ok) return void toast.error(res.error);
    toast.success(`${res.data.copied} activities copied to ${formatDate(copyTo)}`);
  };

  const doSkipDay = async () => {
    if (!range) return;
    const res = await skipDay(range.start);
    if (!res.ok) return void toast.error(res.error);
    toast.success(`${res.data.skipped} planned activities marked as skipped (unavoidable)`);
  };

  return (
    <div className="planner space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon-sm" aria-label="Previous" onClick={() => api()?.prev()}><ChevronLeft /></Button>
          <Button variant="outline" size="sm" onClick={() => api()?.gotoDate(today)}>Today</Button>
          <Button variant="outline" size="icon-sm" aria-label="Next" onClick={() => api()?.next()}><ChevronRight /></Button>
        </div>
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold sm:text-base" aria-live="polite">{title}{loading && <span className="ml-2 text-xs font-normal text-muted-foreground">loading…</span>}</h2>
        <div role="tablist" aria-label="View" className="inline-flex rounded-lg border bg-card p-0.5">
          {views.map((v) => (
            <button key={v} role="tab" aria-selected={viewType === v} onClick={() => api()?.changeView(v)}
              className={cn("rounded-md px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground", viewType === v && "bg-muted font-medium text-foreground")}>
              {VIEW_LABEL[v]}
            </button>
          ))}
        </div>
        <Button size="sm" variant="ghost" aria-label="Undo last change" title="Undo (Ctrl+Z)" onClick={() => void undoLast()}><Undo2 /></Button>
        <Button size="sm" onClick={addNow}><Plus aria-hidden /> Add</Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
          <TextInput aria-label="Search activities" placeholder="Search activities" className="h-9 w-56 pl-8" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {viewType === "timeGridDay" && range && (
          <>
            <Button size="sm" variant="outline" onClick={() => setTarget({ mode: "create", startLocal: `${range.start}T12:00`, endLocal: `${range.start}T13:00`, unplanned: true })}>
              <Check aria-hidden /> Log unplanned activity
            </Button>
            <span className="inline-flex items-center gap-1">
              <Button size="sm" variant="outline" onClick={() => void doCopyDay()}><CopyPlus aria-hidden /> Duplicate day to</Button>
              <TextInput type="date" aria-label="Duplicate this day to" className="h-8 w-40" value={copyTo} onChange={(e) => setCopyTo(e.target.value)} />
            </span>
            <Button size="sm" variant="ghost" onClick={() => void doSkipDay()} title="For a holiday, illness or another unavoidable change">Skip whole day</Button>
          </>
        )}
        <span className="ml-auto flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1"><span className="inline-block size-3 rounded-sm bg-[color-mix(in_oklab,var(--muted-foreground)_18%,transparent)]" /> sleep window</span>
          <span className="inline-flex items-center gap-1"><span className="inline-block size-3 rounded-sm bg-[color-mix(in_oklab,var(--series-1)_14%,transparent)]" /> focus window</span>
          <span className="inline-flex items-center gap-1"><span className="inline-block h-3 w-3 border-l-2 border-dashed border-[color:var(--series-2)]" /> planned session</span>
          <span className="inline-flex items-center gap-1"><AlertTriangle className="size-3" /> conflict</span>
        </span>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        <FullCalendar
          ref={ref}
          plugins={[timeGridPlugin, dayGridPlugin, listPlugin, interactionPlugin]}
          initialView={initialView}
          initialDate={initialDate ?? today}
          views={{ timeGridThreeDay: { type: "timeGrid", duration: { days: 3 }, buttonText: "3 days" } }}
          headerToolbar={false}
          timeZone="UTC"
          now={() => toWall(new Date().toISOString(), tz)}
          firstDay={1}
          height={height}
          slotMinTime={dayStart}
          slotMaxTime={dayEnd}
          scrollTime={`${pad(Math.max(5, new Date().getHours() - 1))}:00:00`}
          slotDuration="00:30:00"
          snapDuration="00:15:00"
          slotLabelFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
          eventTimeFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
          dayHeaderFormat={viewType === "dayGridMonth" ? { weekday: "short" } : { weekday: "short", day: "numeric", month: "short" }}
          allDaySlot={false}
          nowIndicator
          editable
          selectable
          selectMirror
          eventResizableFromStart
          longPressDelay={350}
          eventLongPressDelay={350}
          selectLongPressDelay={350}
          dayMaxEvents={4}
          events={events}
          datesSet={onDatesSet}
          select={onSelect}
          dateClick={onDateClick}
          eventClick={onEventClick}
          eventDrop={onDrop}
          eventResize={onResize}
          eventDidMount={(info) => {
            const c = (info.event.extendedProps as { color?: string }).color;
            if (c) info.el.style.setProperty("--ev", c);
          }}
          eventContent={(arg) => <EventBody arg={arg} conflict={conflictIds.has(arg.event.id)} />}
          noEventsContent="Nothing planned in this period."
        />
      </div>

      <ActivityDialog target={target} onClose={() => setTarget(null)} categories={categories} prefs={prefs} tz={tz} others={others} rules={rules} templates={templates} />
    </div>
  );
}

function EventBody({ arg, conflict }: { arg: EventContentArg; conflict: boolean }) {
  const { activity, session, category } = arg.event.extendedProps as { activity?: Activity; session?: Session; category?: string | null };
  const short = (arg.event.end?.getTime() ?? 0) - (arg.event.start?.getTime() ?? 0) <= 45 * 60000;
  const status = activity && activity.status !== "planned" ? ACTIVITY_STATUS_LABEL[activity.status] : null;
  if (arg.view.type.startsWith("list") || arg.view.type === "dayGridMonth") {
    return (
      <span className="flex min-w-0 items-center gap-1.5 truncate text-xs">
        {arg.view.type === "dayGridMonth" && <span className="tabular text-muted-foreground">{arg.timeText}</span>}
        <span className="truncate">{arg.event.title}</span>
        {status && <span className="text-muted-foreground">· {status}</span>}
        {conflict && <AlertTriangle className="size-3 shrink-0" aria-label="Conflict" />}
      </span>
    );
  }
  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden text-[11px] leading-tight">
      <div className="flex items-center gap-1">
        {conflict && <AlertTriangle className="size-3 shrink-0" aria-label="Conflict" />}
        <span className="truncate font-medium">{arg.event.title}</span>
      </div>
      {!short && <div className="truncate tabular text-muted-foreground">{arg.timeText}</div>}
      {!short && activity?.kind === "femdom_planned" && (
        <div className="truncate text-muted-foreground">intended {formatMinutes(activity.planned_duration)}{activity.max_duration ? ` · max ${formatMinutes(activity.max_duration)}` : ""}</div>
      )}
      {!short && session && <div className="truncate text-muted-foreground">{formatMinutes(session.duration_minutes)}{session.intended_duration ? ` · intended ${formatMinutes(session.intended_duration)}` : ""}</div>}
      {!short && category && <div className="truncate text-muted-foreground">{category}</div>}
      {status && <div className="truncate font-medium">{status}</div>}
    </div>
  );
}
