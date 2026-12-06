"use client";

// Create or edit one planned block. Used by the planner (click a slot / an event) and by Quick Add.

import Link from "next/link";
import { useState, useTransition } from "react";
import { AlertTriangle, CalendarClock, Copy, Info, Repeat, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ChipsInput, Field, NativeSelect, TextArea, TextInput } from "@/components/form-controls";
import { TemplatePicker } from "@/components/template-picker";
import {
  addRuleException, deleteActivity, duplicateActivity, makeWeekly, restoreActivity, saveActivity, saveRule, setActivityStatus,
} from "@/app/actions/planner";
import { addDays, formatMinutes, timeToMinutes, type ISODate } from "@/lib/dates";
import { ACTIVITY_KINDS, ACTIVITY_STATUSES, CATEGORY_GROUPS, DEVIATION_REASONS, PRIORITIES, RECURRENCE_TYPES, WEEKDAYS } from "@/lib/domain";
import { findConflicts } from "@/lib/planner/conflicts";
import { describeRule, fromWall, toWall } from "@/lib/planner/recurrence";
import { pushUndo } from "@/lib/undo";
import { cn } from "@/lib/utils";
import type {
  Activity, ActivityCategory, ActivityKind, ActivityReminders, ActivityStatus, DeviationReason, Priority, RecurrenceType, RecurringRule, Template, UserPreferences,
} from "@/lib/types";

export type DialogTarget =
  | { mode: "create"; startLocal: string; endLocal: string; preset?: Partial<Pick<Activity, "kind" | "title" | "category_id">>; unplanned?: boolean }
  | { mode: "edit"; activity: Activity };

interface Props {
  target: DialogTarget | null;
  onClose: () => void;
  categories: ActivityCategory[];
  prefs: UserPreferences;
  tz: string;
  /** Activities around the same time, for conflict checks. */
  others: Activity[];
  rules: RecurringRule[];
  templates?: Template[];
}

const pad = (n: number) => String(n).padStart(2, "0");
function hhmm(min: number) {
  const m = ((min % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

export function ActivityDialog(props: Props) {
  return (
    <Dialog open={!!props.target} onOpenChange={(o) => { if (!o) props.onClose(); }}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        {props.target && <ActivityForm key={props.target.mode === "edit" ? props.target.activity.id + props.target.activity.updated_at : props.target.startLocal} {...props} target={props.target} />}
      </DialogContent>
    </Dialog>
  );
}

function ActivityForm({ target, onClose, categories, prefs, tz, others, rules, templates = [] }: Props & { target: DialogTarget }) {
  const editing = target.mode === "edit" ? target.activity : null;
  const rule = editing?.recurrence_rule_id ? rules.find((r) => r.id === editing.recurrence_rule_id) ?? null : null;
  const startWall = editing ? toWall(editing.start_datetime, tz) : target.mode === "create" ? target.startLocal : "";
  const endWall = editing ? toWall(editing.end_datetime, tz) : target.mode === "create" ? target.endLocal : "";
  const preset = target.mode === "create" ? target.preset : undefined;

  const [title, setTitle] = useState(editing?.title ?? preset?.title ?? "");
  const [kind, setKind] = useState<ActivityKind>(editing?.kind ?? preset?.kind ?? "regular");
  const [categoryId, setCategoryId] = useState<string | null>(editing?.category_id ?? preset?.category_id ?? null);
  const [date, setDate] = useState<ISODate>(startWall.slice(0, 10));
  const [start, setStart] = useState(startWall.slice(11, 16));
  const [end, setEnd] = useState(endWall.slice(11, 16));
  const [priority, setPriority] = useState<Priority>(editing?.priority ?? "normal");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [maxDuration, setMaxDuration] = useState<number | null>(editing?.max_duration ?? prefs.default_max_minutes ?? null);
  const [reminders, setReminders] = useState<ActivityReminders>(editing?.reminders ?? { pre: 10, intendedStop: true, finalStop: true, post: 10 });
  const [status, setStatus] = useState<ActivityStatus>(editing?.status ?? (target.mode === "create" && target.unplanned ? "completed" : "planned"));
  const [actual, setActual] = useState<number | null>(editing?.actual_duration ?? null);
  const [reason, setReason] = useState<DeviationReason | null>(editing?.deviation_reason ?? null);
  const [repeat, setRepeat] = useState<RecurrenceType | "once">("once");
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [interval, setInterval] = useState(1);
  const [until, setUntil] = useState<string>("");
  const [scope, setScope] = useState<"one" | "following" | "all">("one");
  const [copyDate, setCopyDate] = useState<string>(addDays(startWall.slice(0, 10), 1));
  const [reschedule, setReschedule] = useState<{ date: string; time: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const unplanned = editing?.unplanned ?? (target.mode === "create" && !!target.unplanned);

  const crossesMidnight = timeToMinutes(end) <= timeToMinutes(start);
  const endDate = crossesMidnight ? addDays(date, 1) : date;
  const startLocal = `${date}T${start}`;
  const endLocal = `${endDate}T${end}`;
  const duration = (timeToMinutes(end) - timeToMinutes(start) + 1440) % 1440 || 1440;
  const isSession = kind === "femdom_planned";

  let conflicts: ReturnType<typeof findConflicts> = [];
  try {
    conflicts = findConflicts(
      { id: editing?.id, kind, start_datetime: fromWall(startLocal, tz), end_datetime: fromWall(endLocal, tz), max_duration: isSession ? maxDuration : null, category_id: categoryId },
      others, new Map(categories.map((c) => [c.id, c])), prefs, tz,
    );
  } catch {
    conflicts = []; // an incomplete date or time while typing
  }

  const input = () => ({
    title, category_id: categoryId, kind, start_local: startLocal, end_local: endLocal, priority, status,
    actual_duration: status === "completed" ? (actual ?? null) : status === "partial" ? actual : null,
    deviation_reason: status === "partial" || status === "skipped" ? reason : null,
    description: description || null, notes: notes || null,
    max_duration: isSession ? maxDuration : null, reminders: isSession ? reminders : {}, unplanned,
  });

  const ruleInput = (r: { recurrence_type: RecurrenceType; weekdays: number[]; interval: number; start_date: ISODate; end_date: ISODate | null; exception_dates: string[] }) => ({
    ...r, enabled: true, title, category_id: categoryId, kind, start_time: start, end_time: end, priority,
    description: description || null, max_duration: isSession ? maxDuration : null, reminders: isSession ? reminders : {},
  });

  const save = () => startTransition(async () => {
    if (!title.trim()) return void toast.error("Enter a title");
    // New series
    if (!editing && repeat !== "once") {
      const res = await saveRule(null, ruleInput({ recurrence_type: repeat, weekdays, interval, start_date: date, end_date: until || null, exception_dates: [] }));
      if (!res.ok) return void toast.error(res.error);
      toast.success("Recurring activity created");
      return onClose();
    }
    // Series edit for this-and-following / all
    if (editing && rule && scope !== "one") {
      const res = await saveRule(rule.id, ruleInput({ recurrence_type: rule.recurrence_type, weekdays: rule.weekdays, interval: rule.interval, start_date: scope === "all" ? rule.start_date : date, end_date: rule.end_date, exception_dates: rule.exception_dates }), { scope: scope === "all" ? "all" : "following", fromDate: date });
      if (!res.ok) return void toast.error(res.error);
      // Status and notes always belong to this occurrence.
      if (status !== editing.status || actual !== editing.actual_duration || reason !== editing.deviation_reason) {
        const st = await setActivityStatus(editing.id, { status, actual_duration: actual, deviation_reason: reason });
        if (!st.ok) return void toast.error(st.error);
      }
      toast.success(scope === "all" ? "Series updated" : "This and following occurrences updated");
      return onClose();
    }
    const snapshot = editing;
    const res = await saveActivity(editing?.id ?? null, input());
    if (!res.ok) return void toast.error(res.error);
    if (snapshot) pushUndo("Activity updated", () => restoreActivity(snapshot));
    else toast.success(unplanned ? "Logged" : "Added to the schedule");
    onClose();
  });

  const quickStatus = (s: ActivityStatus) => {
    setStatus(s);
    if (s === "completed" && actual == null) setActual(null);
  };

  const remove = () => startTransition(async () => {
    if (!editing) return;
    const snapshot = editing;
    const res = await deleteActivity(editing.id);
    if (!res.ok) return void toast.error(res.error);
    pushUndo(rule ? "Occurrence removed" : "Activity deleted", () => restoreActivity(snapshot));
    onClose();
  });

  const duplicate = (toDate: string) => startTransition(async () => {
    if (!editing) return;
    const res = await duplicateActivity(editing.id, fromWall(`${toDate}T${start}`, tz));
    if (!res.ok) return void toast.error(res.error);
    toast.success(`Copied to ${toDate}`);
    onClose();
  });

  const doReschedule = () => startTransition(async () => {
    if (!editing || !reschedule) return;
    const res = await duplicateActivity(editing.id, fromWall(`${reschedule.date}T${reschedule.time}`, tz), true);
    if (!res.ok) return void toast.error(res.error);
    const snapshot = editing;
    pushUndo("Rescheduled", async () => {
      const r = await restoreActivity(snapshot);
      return r;
    });
    onClose();
  });

  const weekly = () => startTransition(async () => {
    if (!editing) return;
    const res = await makeWeekly(editing.id);
    if (!res.ok) return void toast.error(res.error);
    toast.success("Now repeats every week");
    onClose();
  });

  const exceptDate = () => startTransition(async () => {
    if (!editing || !rule || !editing.occurrence_date) return;
    const res = await addRuleException(rule.id, editing.occurrence_date);
    if (!res.ok) return void toast.error(res.error);
    toast.success("Skipped on this date (exception added to the series)");
    onClose();
  });

  const catGroups = CATEGORY_GROUPS.map((g) => ({ ...g, cats: categories.filter((c) => c.group_key === g.value) })).filter((g) => g.cats.length);

  return (
    <>
      <DialogHeader>
        <DialogTitle>{editing ? (unplanned ? "Logged activity" : "Edit activity") : unplanned ? "Log what you did" : "Add to the schedule"}</DialogTitle>
        <DialogDescription>
          {rule ? <span className="inline-flex items-center gap-1"><Repeat className="size-3.5" aria-hidden /> {describeRule(rule)}, {rule.start_time.slice(0, 5)}–{rule.end_time.slice(0, 5)}</span>
            : `Times are in ${tz}.`}
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4">
        {!editing && (
          <TemplatePicker kind="activity" templates={templates}
            onApply={(p) => {
              if (typeof p.title === "string") setTitle(p.title);
              if (typeof p.kind === "string") setKind(p.kind as ActivityKind);
              if (p.category_id === null || typeof p.category_id === "string") setCategoryId((p.category_id as string | null) && categories.some((c) => c.id === p.category_id) ? (p.category_id as string) : null);
              if (typeof p.priority === "string") setPriority(p.priority as Priority);
              if (typeof p.description === "string") setDescription(p.description);
              if (typeof p.max_duration === "number") setMaxDuration(p.max_duration);
              if (typeof p.duration === "number") setEnd(hhmm(timeToMinutes(start) + p.duration));
            }}
            current={() => ({ title, kind, category_id: categoryId, priority, description: description || null, duration, max_duration: isSession ? maxDuration : null })}
          />
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Title" htmlFor="act-title" className="sm:col-span-2">
            <TextInput id="act-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Cybersecurity study" autoFocus={!editing} />
          </Field>
          <Field label="Type" htmlFor="act-kind">
            <NativeSelect id="act-kind" value={kind} onChange={(e) => {
              const k = e.target.value as ActivityKind;
              setKind(k);
              if (k !== "regular") {
                const femdomCat = categories.find((c) => c.group_key === "femdom" && (k === "femdom_planned" ? /session/i.test(c.name) : k === "femdom_reflection" ? /reflection/i.test(c.name) : /non-consumption/i.test(c.name)));
                if (femdomCat) setCategoryId(femdomCat.id);
                if (!title) setTitle(ACTIVITY_KINDS.find((x) => x.value === k)!.label.replace(" (optional)", ""));
              }
            }}>
              {ACTIVITY_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Category" htmlFor="act-cat">
            <NativeSelect id="act-cat" value={categoryId ?? ""} onChange={(e) => setCategoryId(e.target.value || null)}>
              <option value="">Uncategorised</option>
              {catGroups.map((g) => (
                <optgroup key={g.value} label={g.label}>
                  {g.cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </optgroup>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Date" htmlFor="act-date">
            <TextInput id="act-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Start" htmlFor="act-start"><TextInput id="act-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
            <Field label="End" htmlFor="act-end"><TextInput id="act-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
          </div>
        </div>
        <p className="-mt-2 text-xs text-muted-foreground">
          Duration <strong className="tabular text-foreground">{formatMinutes(duration)}</strong>{crossesMidnight && " · ends the next day"}
          {" · "}
          {[30, 60, 90, 120].map((m) => (
            <button key={m} type="button" className="mx-0.5 rounded px-1 underline-offset-2 hover:underline" onClick={() => setEnd(hhmm(timeToMinutes(start) + m))}>{formatMinutes(m)}</button>
          ))}
        </p>

        {isSession && (
          <div className="space-y-3 rounded-lg border border-dashed p-3">
            <p className="text-xs text-muted-foreground">An optional plan, not an obligation. It is never extended automatically; if a session runs longer, the difference is recorded as it happened.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Intended duration" hint="Set by the start and end time."><div className="h-9 rounded-lg border bg-muted/40 px-3 py-2 text-sm tabular">{formatMinutes(duration)}</div></Field>
              <Field label="Maximum duration (optional)" htmlFor="act-max" hint="A hard upper limit for the final-stop reminder.">
                <TextInput id="act-max" type="number" min={duration} max={1440} value={maxDuration ?? ""} onChange={(e) => setMaxDuration(e.target.value === "" ? null : Number(e.target.value))} />
              </Field>
            </div>
            <fieldset className="space-y-1.5 text-sm">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">Discreet reminders (while the app is open)</legend>
              <label className="flex items-center gap-2"><input type="checkbox" checked={reminders.pre != null} onChange={(e) => setReminders({ ...reminders, pre: e.target.checked ? 10 : null })} />
                Before it starts{reminders.pre != null && <><TextInput type="number" min={1} max={240} className="h-7 w-16" value={reminders.pre ?? ""} onChange={(e) => setReminders({ ...reminders, pre: Number(e.target.value) || 1 })} /> min</>}
              </label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={!!reminders.intendedStop} onChange={(e) => setReminders({ ...reminders, intendedStop: e.target.checked })} /> At the intended stopping time</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={!!reminders.finalStop} disabled={!maxDuration} onChange={(e) => setReminders({ ...reminders, finalStop: e.target.checked })} /> At the final stopping time (maximum)</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={reminders.post != null} onChange={(e) => setReminders({ ...reminders, post: e.target.checked ? 10 : null })} />
                Post-session check-in{reminders.post != null && <><TextInput type="number" min={0} max={240} className="h-7 w-16" value={reminders.post ?? ""} onChange={(e) => setReminders({ ...reminders, post: Number(e.target.value) || 0 })} /> min after</>}
              </label>
            </fieldset>
          </div>
        )}

        {conflicts.length > 0 && (
          <ul className="space-y-1.5" aria-live="polite">
            {conflicts.map((c, i) => (
              <li key={i} className={cn("flex gap-2 rounded-md px-2.5 py-1.5 text-xs", c.severity === "warning" ? "bg-[color:var(--status-warning)]/15" : "bg-muted text-muted-foreground")}>
                {c.severity === "warning" ? <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-label="Warning" /> : <Info className="mt-0.5 size-3.5 shrink-0" aria-label="Note" />}
                {c.message}
              </li>
            ))}
          </ul>
        )}

        {!editing && !unplanned && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Repeat" htmlFor="act-repeat">
              <NativeSelect id="act-repeat" value={repeat} onChange={(e) => setRepeat(e.target.value as RecurrenceType | "once")}>
                {RECURRENCE_TYPES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </NativeSelect>
            </Field>
            {repeat !== "once" && (
              <Field label="Until (optional)" htmlFor="act-until"><TextInput id="act-until" type="date" min={date} value={until} onChange={(e) => setUntil(e.target.value)} /></Field>
            )}
            {repeat === "weekly" && (
              <div className="sm:col-span-2">
                <ChipsInput options={WEEKDAYS.map((w, i) => ({ value: String(i), label: w }))} value={weekdays.map(String)} onChange={(v) => setWeekdays(v.map(Number))} />
                <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">Every <TextInput type="number" min={1} max={52} className="h-7 w-14" value={interval} onChange={(e) => setInterval(Math.max(1, Number(e.target.value) || 1))} /> week(s)</label>
              </div>
            )}
            {repeat === "interval" && (
              <label className="flex items-center gap-2 text-sm">Every <TextInput type="number" min={1} max={52} className="h-8 w-16" value={interval} onChange={(e) => setInterval(Math.max(1, Number(e.target.value) || 1))} /> days</label>
            )}
          </div>
        )}

        {(editing || unplanned) && (
          <div className="space-y-3 rounded-lg bg-muted/40 p-3">
            <div className="text-xs font-medium text-muted-foreground">What happened</div>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Status">
              {ACTIVITY_STATUSES.filter((s) => s.value !== "rescheduled" || status === "rescheduled").map((s) => (
                <button key={s.value} type="button" role="radio" aria-checked={status === s.value} onClick={() => quickStatus(s.value)}
                  className={cn("rounded-full border px-3 py-1 text-xs hover:bg-muted", status === s.value && "border-primary bg-primary text-primary-foreground hover:bg-primary")}>
                  {s.label}
                </button>
              ))}
            </div>
            {(status === "completed" || status === "partial") && (
              <Field label={status === "partial" ? "Actual duration (required)" : "Actual duration (optional)"} htmlFor="act-actual" hint={status === "completed" ? `Leave empty if it took the planned ${formatMinutes(duration)}.` : undefined}>
                <div className="flex items-center gap-2"><TextInput id="act-actual" type="number" min={0} max={1440} className="w-28" value={actual ?? ""} onChange={(e) => setActual(e.target.value === "" ? null : Number(e.target.value))} /> <span className="text-sm text-muted-foreground">min</span></div>
              </Field>
            )}
            {(status === "partial" || status === "skipped") && kind !== "femdom_planned" && (
              <Field label="Reason (optional)" htmlFor="act-reason" hint="Not every change is a failure. Unavoidable changes do not count against adherence.">
                <NativeSelect id="act-reason" value={reason ?? ""} onChange={(e) => setReason((e.target.value || null) as DeviationReason | null)}>
                  <option value="">Not specified</option>
                  {DEVIATION_REASONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                </NativeSelect>
              </Field>
            )}
          </div>
        )}

        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">Priority, description and notes</summary>
          <div className="mt-3 space-y-3">
            <Field label="Priority" htmlFor="act-pri">
              <NativeSelect id="act-pri" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
                {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Description" htmlFor="act-desc"><TextArea id="act-desc" rows={2} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
            <Field label="Notes" htmlFor="act-notes"><TextArea id="act-notes" rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          </div>
        </details>

        {editing && rule && (
          <Field label="Apply changes to">
            <div className="flex flex-wrap gap-1.5" role="radiogroup">
              {([["one", "This occurrence"], ["following", "This and following"], ["all", "All in the series"]] as const).map(([v, l]) => (
                <button key={v} type="button" role="radio" aria-checked={scope === v} onClick={() => setScope(v)}
                  className={cn("rounded-full border px-3 py-1 text-xs hover:bg-muted", scope === v && "border-primary bg-primary text-primary-foreground hover:bg-primary")}>{l}</button>
              ))}
            </div>
          </Field>
        )}

        {editing && (
          <div className="space-y-2 border-t pt-3">
            {isSession && (
              <div className="flex flex-wrap gap-2">
                {editing.related_session_id ? (
                  <Link href={`/sessions/view?id=${editing.related_session_id}`} className="text-sm text-primary hover:underline">Open the recorded session</Link>
                ) : (
                  <Link href={`/sessions/new?activity=${editing.id}`} className="text-sm text-primary hover:underline">Record the actual session</Link>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => duplicate(copyDate)}><Copy aria-hidden /> Copy to</Button>
              <TextInput type="date" aria-label="Copy to date" className="h-8 w-40" value={copyDate} onChange={(e) => setCopyDate(e.target.value)} />
              {!rule && !unplanned && <Button type="button" variant="outline" size="sm" disabled={pending} onClick={weekly}><Repeat aria-hidden /> Repeat weekly</Button>}
              {rule && editing.occurrence_date && <Button type="button" variant="outline" size="sm" disabled={pending} onClick={exceptDate}>Skip this date in the series</Button>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {reschedule ? (
                <>
                  <TextInput type="date" aria-label="New date" className="h-8 w-40" value={reschedule.date} onChange={(e) => setReschedule({ ...reschedule, date: e.target.value })} />
                  <TextInput type="time" aria-label="New start time" className="h-8 w-28" value={reschedule.time} onChange={(e) => setReschedule({ ...reschedule, time: e.target.value })} />
                  <Button type="button" size="sm" disabled={pending} onClick={doReschedule}>Move there</Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setReschedule(null)}>Cancel</Button>
                </>
              ) : (
                <Button type="button" variant="outline" size="sm" onClick={() => setReschedule({ date, time: start })}><CalendarClock aria-hidden /> Reschedule</Button>
              )}
            </div>
          </div>
        )}
      </div>

      <DialogFooter className="flex-row items-center justify-between gap-2 sm:justify-between">
        {editing ? (
          <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={remove}><Trash2 aria-hidden /> {rule ? "Remove occurrence" : "Delete"}</Button>
        ) : <span />}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={save}>{pending ? "Saving…" : editing ? "Save" : unplanned ? "Log" : "Add"}</Button>
        </div>
      </DialogFooter>
    </>
  );
}
