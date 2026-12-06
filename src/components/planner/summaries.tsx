"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, NativeSelect, TextArea } from "@/components/form-controls";
import { Change, HowCalculated, Section } from "@/components/page";
import { saveDailyReflection, saveWeeklyReflection, setActivityStatus } from "@/app/actions/planner";
import { getActivities, getCheckins, getDailySummaries, getSessions, getWeeklySummaries } from "@/lib/data";
import { addDays, formatDate, formatMinutes, type ISODate } from "@/lib/dates";
import { DEVIATION_LABEL } from "@/lib/domain";
import { fromWall, toWall } from "@/lib/planner/recurrence";
import { BUCKET_LABEL, snapshotOf, summariseRoutine, type RoutineSummary, type SummaryBucket } from "@/lib/planner/summary";
import { useDataVersion } from "@/lib/refresh";
import { pushUndo } from "@/lib/undo";
import { restoreActivity } from "@/app/actions/planner";
import { cn } from "@/lib/utils";
import type { Activity, ActivityCategory, DailyCheckin, DailyScheduleSummary, Session, UserPreferences, WeeklyScheduleSummary } from "@/lib/types";

interface Base {
  tz: string;
  prefs: UserPreferences;
  categories: ActivityCategory[];
}

function useRoutineData(start: ISODate, end: ISODate, tz: string) {
  const version = useDataVersion();
  const [data, setData] = useState<{ activities: Activity[]; sessions: Session[]; checkins: DailyCheckin[] } | null>(null);
  useEffect(() => {
    let alive = true;
    Promise.all([
      getActivities({ fromIso: fromWall(`${start}T00:00`, tz), toIso: fromWall(`${addDays(end, 1)}T00:00`, tz) }),
      getSessions({ from: start, to: end }),
      getCheckins({ from: start, to: end }),
    ]).then(([activities, sessions, checkins]) => alive && setData({ activities, sessions, checkins }))
      .catch((e: unknown) => toast.error(e instanceof Error ? e.message : "Could not load the summary"));
    return () => { alive = false; };
  }, [start, end, tz, version]);
  return data;
}

const BUCKETS: SummaryBucket[] = ["study", "work", "exercise", "sleep", "household", "social", "free_time", "femdom", "other"];

function Totals({ s }: { s: RoutineSummary }) {
  const rows = BUCKETS.filter((b) => s.planned[b] || s.completed[b]);
  return (
    <table className="w-full text-sm">
      <thead className="text-xs text-muted-foreground">
        <tr><th className="py-1 text-left font-medium">Area</th><th className="py-1 text-right font-medium">Planned</th><th className="py-1 text-right font-medium">Done</th></tr>
      </thead>
      <tbody>
        {rows.length === 0 && <tr><td colSpan={3} className="py-2 text-muted-foreground">Nothing planned.</td></tr>}
        {rows.map((b) => (
          <tr key={b} className="border-t">
            <td className="py-1.5">{BUCKET_LABEL[b]}</td>
            <td className="py-1.5 text-right tabular">{formatMinutes(s.planned[b])}</td>
            <td className="py-1.5 text-right tabular">{formatMinutes(s.completed[b])}</td>
          </tr>
        ))}
        <tr className="border-t font-medium">
          <td className="py-1.5">Total scheduled</td>
          <td className="py-1.5 text-right tabular">{formatMinutes(s.plannedTotal)}</td>
          <td className="py-1.5 text-right tabular">{formatMinutes(s.completedTotal)}</td>
        </tr>
      </tbody>
    </table>
  );
}

function KeyFigures({ s, prefs }: { s: RoutineSummary; prefs: UserPreferences }) {
  const c = s.consumption;
  const items: [string, string, string?][] = [
    ["Schedule adherence", s.adherence == null ? "—" : `${s.adherence}%`, s.adherence == null ? "no recorded outcomes yet" : `of ${formatMinutes(s.adherenceBaseMinutes)} with a recorded outcome`],
    ["Femdom consumption", formatMinutes(c.actualMinutes), `${c.sessions} session(s)${c.plannedSessions ? ` · planned ${formatMinutes(c.plannedMinutes)}` : ""}`],
    ["Planned vs actual (linked)", c.linkedSessions ? `${c.linkedDifferenceMinutes > 0 ? "+" : c.linkedDifferenceMinutes < 0 ? "−" : ""}${formatMinutes(Math.abs(c.linkedDifferenceMinutes))}` : "—", c.linkedSessions ? `${c.linkedSessions} planned session(s) recorded` : `${c.unplannedSessions} unplanned session(s)`],
    ["Time displaced by consumption", formatMinutes(s.displacedMinutes), `${s.displacedActivities} activit${s.displacedActivities === 1 ? "y" : "ies"}`],
    ["Sleep", s.sleep.avgMinutes == null ? "—" : formatMinutes(s.sleep.avgMinutes), s.sleep.nights ? `${s.sleep.nightsMeetingMinimum} of ${s.sleep.nights} night(s) ≥ ${formatMinutes(prefs.min_sleep_minutes)} (check-ins)` : "no sleep recorded in check-ins"],
  ];
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {items.map(([k, v, sub]) => (
        <div key={k} className="rounded-lg border p-2.5">
          <dt className="text-xs text-muted-foreground">{k}</dt>
          <dd className="text-lg font-semibold tabular">{v}</dd>
          {sub && <dd className="text-[11px] text-muted-foreground">{sub}</dd>}
        </div>
      ))}
    </dl>
  );
}

function StatusList({ title, items, tz, actions }: { title: string; items: Activity[]; tz: string; actions?: boolean }) {
  const [pending, start] = useTransition();
  if (!items.length) return null;
  const set = (a: Activity, status: "completed" | "skipped") => start(async () => {
    const res = await setActivityStatus(a.id, { status, actual_duration: null, deviation_reason: null });
    if (!res.ok) return void toast.error(res.error);
    pushUndo(status === "completed" ? `Marked "${a.title}" done` : `Marked "${a.title}" skipped`, () => restoreActivity(a));
  });
  return (
    <div>
      <h3 className="mb-1.5 text-xs font-medium text-muted-foreground">{title}</h3>
      <ul className="divide-y rounded-lg border text-sm">
        {items.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-2 px-2.5 py-1.5">
            <span className="tabular text-muted-foreground">{toWall(a.start_datetime, tz).slice(11, 16)}</span>
            <span className="min-w-0 flex-1 truncate">{a.title}</span>
            {a.deviation_reason && <span className="text-xs text-muted-foreground">{DEVIATION_LABEL[a.deviation_reason]}</span>}
            {a.status === "partial" && <span className="text-xs text-muted-foreground tabular">{formatMinutes(a.actual_duration)} of {formatMinutes(a.planned_duration)}</span>}
            {actions && (
              <span className="flex gap-1">
                <Button size="xs" variant="outline" disabled={pending} onClick={() => set(a, "completed")}><Check aria-hidden /> Done</Button>
                <Button size="xs" variant="ghost" disabled={pending} onClick={() => set(a, "skipped")}><X aria-hidden /> Skipped</Button>
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------

export function DaySummaryPanel({ date, tz, prefs, categories }: Base & { date: ISODate }) {
  const data = useRoutineData(date, date, tz);
  const version = useDataVersion();
  const [saved, setSaved] = useState<DailyScheduleSummary | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    getDailySummaries({ from: date, to: date }).then((r) => alive && setSaved(r[0] ?? null)).catch(() => alive && setSaved(null));
    return () => { alive = false; };
  }, [date, version]);

  const s = useMemo(() => data && summariseRoutine({ ...data, categories, prefs, tz, now: new Date().toISOString() }, date, date), [data, categories, prefs, tz, date]);
  if (!s) return <Section title={`Day summary · ${formatDate(date, "EEE d MMM")}`}><p className="text-sm text-muted-foreground">Loading…</p></Section>;

  return (
    <Section title={`Day summary · ${formatDate(date, "EEE d MMM")}`} description="Planned versus what actually happened. Activities without a status are listed, not counted.">
      <div className="space-y-4">
        <KeyFigures s={s} prefs={prefs} />
        <Totals s={s} />
        <StatusList title={`Needs a status (${s.unrecordedActivities.length})`} items={s.unrecordedActivities} tz={tz} actions />
        <StatusList title="Missed, skipped or partly done" items={s.missed} tz={tz} />
        <StatusList title="Unplanned activities" items={s.unplannedActivities} tz={tz} />
        <HowCalculated>
          <p>Adherence = minutes completed (capped at the plan) ÷ planned minutes, over activities with a recorded outcome. Changes marked “unavoidable”, rescheduled blocks and optional planned sessions are left out.</p>
          <p>Displaced time = planned minutes you marked as displaced by consumption, plus overlap between recorded sessions and planned activities that were not completed.</p>
        </HowCalculated>
        {saved !== undefined && <DailyReflection key={saved?.updated_at ?? "new"} date={date} saved={saved} summary={s} />}
      </div>
    </Section>
  );
}

function DailyReflection({ date, saved, summary }: { date: ISODate; saved: DailyScheduleSummary | null; summary: RoutineSummary }) {
  const [v, setV] = useState({
    went_well: saved?.went_well ?? "", postponed: saved?.postponed ?? "", change_tomorrow: saved?.change_tomorrow ?? "",
    femdom_interfered: saved?.femdom_interfered ?? null, followed_limits: saved?.followed_limits ?? null,
  });
  const [pending, start] = useTransition();
  const save = () => start(async () => {
    const res = await saveDailyReflection({ summary_date: date, ...v, went_well: v.went_well || null, postponed: v.postponed || null, change_tomorrow: v.change_tomorrow || null }, snapshotOf(summary));
    if (!res.ok) return void toast.error(res.error);
    toast.success("Reflection saved");
  });
  return (
    <div className="space-y-3 border-t pt-4">
      <h3 className="text-sm font-medium">Reflection</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="What went well?" htmlFor="r-well"><TextArea id="r-well" rows={2} maxLength={2000} value={v.went_well} onChange={(e) => setV({ ...v, went_well: e.target.value })} /></Field>
        <Field label="What did I postpone?" htmlFor="r-post"><TextArea id="r-post" rows={2} maxLength={2000} value={v.postponed} onChange={(e) => setV({ ...v, postponed: e.target.value })} /></Field>
        <Field label="Did femdom interfere with my plans?" htmlFor="r-int">
          <NativeSelect id="r-int" value={v.femdom_interfered ?? ""} onChange={(e) => setV({ ...v, femdom_interfered: (e.target.value || null) as typeof v.femdom_interfered })}>
            <option value="">Not answered</option><option value="no">No</option><option value="somewhat">Somewhat</option><option value="yes">Yes</option>
          </NativeSelect>
        </Field>
        <Field label="Did I follow my intended limits?" htmlFor="r-lim">
          <NativeSelect id="r-lim" value={v.followed_limits ?? ""} onChange={(e) => setV({ ...v, followed_limits: (e.target.value || null) as typeof v.followed_limits })}>
            <option value="">Not answered</option><option value="yes">Yes</option><option value="partly">Partly</option><option value="no">No</option><option value="no_limit">No limit was set</option>
          </NativeSelect>
        </Field>
        <Field label="What should change tomorrow?" htmlFor="r-tom" className="sm:col-span-2"><TextArea id="r-tom" rows={2} maxLength={2000} value={v.change_tomorrow} onChange={(e) => setV({ ...v, change_tomorrow: e.target.value })} /></Field>
      </div>
      <div className="flex items-center gap-3">
        <Button size="sm" disabled={pending} onClick={save}>{pending ? "Saving…" : saved ? "Update reflection" : "Save reflection"}</Button>
        {saved && <span className="text-xs text-muted-foreground">Saved {formatDate(saved.updated_at.slice(0, 10))}; the day&apos;s totals are stored with it.</span>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

export function WeekSummaryPanel({ weekStart, tz, prefs, categories }: Base & { weekStart: ISODate }) {
  const prevStart = addDays(weekStart, -7);
  const data = useRoutineData(prevStart, addDays(weekStart, 6), tz);
  const version = useDataVersion();
  const [saved, setSaved] = useState<WeeklyScheduleSummary | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    getWeeklySummaries().then((r) => alive && setSaved(r.find((x) => x.week_start === weekStart) ?? null)).catch(() => alive && setSaved(null));
    return () => { alive = false; };
  }, [weekStart, version]);

  const res = useMemo(() => {
    if (!data) return null;
    const input = { ...data, categories, prefs, tz, now: new Date().toISOString() };
    const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
    return {
      cur: summariseRoutine(input, weekStart, addDays(weekStart, 6), { weekly: true }),
      prev: summariseRoutine(input, prevStart, addDays(prevStart, 6), { weekly: true }),
      days: days.map((d) => ({ date: d, s: summariseRoutine(input, d, d) })),
    };
  }, [data, categories, prefs, tz, weekStart, prevStart]);

  if (!res) return <Section title="Week summary"><p className="text-sm text-muted-foreground">Loading…</p></Section>;
  const { cur, prev, days } = res;
  const h = (m: number) => Math.round((m / 60) * 10) / 10;

  return (
    <Section title={`Week summary · ${formatDate(weekStart, "d MMM")} – ${formatDate(addDays(weekStart, 6), "d MMM")}`} description="Compared with the previous week. Days without recorded outcomes are not treated as missed.">
      <div className="space-y-5">
        <KeyFigures s={cur} prefs={prefs} />

        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr><th className="py-1 text-left font-medium">Day</th><th className="py-1 text-right font-medium">Planned</th><th className="py-1 text-right font-medium">Done</th><th className="py-1 text-right font-medium">Adherence</th><th className="py-1 text-right font-medium">Consumption</th><th className="py-1 text-right font-medium">Displaced</th></tr>
            </thead>
            <tbody>
              {days.map(({ date, s }) => (
                <tr key={date} className="border-t">
                  <td className="py-1.5">{formatDate(date, "EEE d")}</td>
                  <td className="py-1.5 text-right tabular">{formatMinutes(s.plannedTotal)}</td>
                  <td className="py-1.5 text-right tabular">{formatMinutes(s.completedTotal)}</td>
                  <td className="py-1.5 text-right tabular">{s.adherence == null ? "—" : `${s.adherence}%`}</td>
                  <td className="py-1.5 text-right tabular">{s.consumption.sessions ? formatMinutes(s.consumption.actualMinutes) : "—"}</td>
                  <td className="py-1.5 text-right tabular">{s.displacedMinutes ? formatMinutes(s.displacedMinutes) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {cur.targets.length > 0 && (
          <div className="space-y-2.5">
            <h3 className="text-sm font-medium">Weekly targets</h3>
            {cur.targets.map((t) => (
              <div key={t.key}>
                <div className="flex justify-between text-xs"><span>{t.label}</span><span className="tabular text-muted-foreground">{h(t.completedMinutes)}h done · {h(t.plannedMinutes)}h planned · target {h(t.targetMinutes)}h</span></div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, t.pct ?? 0)} aria-label={t.label}>
                  <div className="h-full rounded-full bg-[color:var(--series-1)]" style={{ width: `${Math.min(100, t.pct ?? 0)}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}

        <div>
          <h3 className="mb-1.5 text-sm font-medium">Compared with the previous week</h3>
          <table className="w-full text-sm">
            <tbody>
              {([
                ["Study hours (planner)", h(cur.completed.study), h(prev.completed.study), "higher"],
                ["Work hours (planner)", h(cur.completed.work), h(prev.completed.work), "neutral"],
                ["Exercise hours", h(cur.completed.exercise), h(prev.completed.exercise), "higher"],
                ["Household hours", h(cur.completed.household), h(prev.completed.household), "neutral"],
                ["Social hours", h(cur.completed.social), h(prev.completed.social), "neutral"],
                ["Consumption hours", h(cur.consumption.actualMinutes), h(prev.consumption.actualMinutes), "lower"],
                ["Sessions", cur.consumption.sessions, prev.consumption.sessions, "neutral"],
                ["Average session (min)", cur.consumption.avgSessionMinutes, prev.consumption.avgSessionMinutes, "lower"],
                ["Activities displaced by consumption", cur.displacedActivities, prev.displacedActivities, "lower"],
                ["Schedule adherence (%)", cur.adherence, prev.adherence, "higher"],
                ["Average sleep (h, check-ins)", cur.sleep.avgMinutes == null ? null : h(cur.sleep.avgMinutes), prev.sleep.avgMinutes == null ? null : h(prev.sleep.avgMinutes), "higher"],
              ] as [string, number | null, number | null, "higher" | "lower" | "neutral"][]).map(([k, a, b, good]) => (
                <tr key={k} className="border-t">
                  <td className="py-1.5">{k}</td>
                  <td className="py-1.5 text-right tabular">{a ?? "—"}</td>
                  <td className="py-1.5 pl-3 text-right"><Change current={a} previous={b} goodWhen={good} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-[11px] text-muted-foreground">Study and work from the planner{cur.checkinStudyHours != null ? `; check-ins report ${cur.checkinStudyHours}h study` : ""}{cur.checkinWorkHours != null ? ` and ${cur.checkinWorkHours}h work` : ""}. Planned consumption {formatMinutes(cur.consumption.plannedMinutes)} vs actual {formatMinutes(cur.consumption.actualMinutes)}.</p>
        </div>

        {saved !== undefined && <WeeklyReflection key={saved?.updated_at ?? "new"} weekStart={weekStart} saved={saved} summary={cur} />}
      </div>
    </Section>
  );
}

function WeeklyReflection({ weekStart, saved, summary }: { weekStart: ISODate; saved: WeeklyScheduleSummary | null; summary: RoutineSummary }) {
  const [v, setV] = useState({ went_well: saved?.went_well ?? "", challenges: saved?.challenges ?? "", next_week_focus: saved?.next_week_focus ?? "", femdom_interfered: saved?.femdom_interfered ?? null });
  const [pending, start] = useTransition();
  const save = () => start(async () => {
    const res = await saveWeeklyReflection({ week_start: weekStart, went_well: v.went_well || null, challenges: v.challenges || null, next_week_focus: v.next_week_focus || null, femdom_interfered: v.femdom_interfered }, snapshotOf(summary));
    if (!res.ok) return void toast.error(res.error);
    toast.success("Weekly review saved");
  });
  return (
    <div className="space-y-3 border-t pt-4">
      <h3 className="text-sm font-medium">Weekly review</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="What went well this week?" htmlFor="w-well"><TextArea id="w-well" rows={2} maxLength={2000} value={v.went_well} onChange={(e) => setV({ ...v, went_well: e.target.value })} /></Field>
        <Field label="What was difficult?" htmlFor="w-ch"><TextArea id="w-ch" rows={2} maxLength={2000} value={v.challenges} onChange={(e) => setV({ ...v, challenges: e.target.value })} /></Field>
        <Field label="Did femdom interfere with my plans?" htmlFor="w-int">
          <NativeSelect id="w-int" value={v.femdom_interfered ?? ""} onChange={(e) => setV({ ...v, femdom_interfered: (e.target.value || null) as typeof v.femdom_interfered })}>
            <option value="">Not answered</option><option value="no">No</option><option value="somewhat">Somewhat</option><option value="yes">Yes</option>
          </NativeSelect>
        </Field>
        <Field label="Focus for next week" htmlFor="w-next"><TextArea id="w-next" rows={2} maxLength={2000} value={v.next_week_focus} onChange={(e) => setV({ ...v, next_week_focus: e.target.value })} /></Field>
      </div>
      <Button size="sm" disabled={pending} onClick={save} className={cn(pending && "opacity-70")}>{pending ? "Saving…" : saved ? "Update weekly review" : "Save weekly review"}</Button>
    </div>
  );
}
