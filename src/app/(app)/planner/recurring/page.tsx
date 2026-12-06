"use client";

import { useState, useTransition } from "react";
import { CalendarX, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { ClientPage } from "@/components/client-page";
import { EmptyState, PageHeader, Section } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DeleteButton } from "@/components/delete-button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ChipsInput, Field, NativeSelect, TextInput } from "@/components/form-controls";
import { addRuleException, deleteRule, saveRule, setRuleEnabled } from "@/app/actions/planner";
import { getCategories, getContext, getRules } from "@/lib/data";
import { formatDate, type ISODate } from "@/lib/dates";
import { ACTIVITY_KINDS, CATEGORY_GROUPS, PRIORITIES, RECURRENCE_TYPES, WEEKDAYS } from "@/lib/domain";
import { describeRule } from "@/lib/planner/recurrence";
import type { ActivityCategory, RecurringRule } from "@/lib/types";
import type { RuleInput } from "@/lib/validation";
import { PlannerLinks } from "../views";

function blank(today: ISODate): RuleInput {
  return {
    recurrence_type: "weekly", weekdays: [], start_date: today, end_date: null, interval: 1, enabled: true, title: "", category_id: null,
    kind: "regular", start_time: "09:00", end_time: "10:00", priority: "normal", description: null, max_duration: null, reminders: {}, exception_dates: [],
  };
}

function RuleDialog({ open, onClose, rule, categories, today }: { open: boolean; onClose: () => void; rule: RecurringRule | null; categories: ActivityCategory[]; today: ISODate }) {
  const [v, setV] = useState<RuleInput>(() => rule ? {
    recurrence_type: rule.recurrence_type, weekdays: rule.weekdays, start_date: rule.start_date, end_date: rule.end_date, interval: rule.interval, enabled: rule.enabled,
    title: rule.title, category_id: rule.category_id, kind: rule.kind, start_time: rule.start_time.slice(0, 5), end_time: rule.end_time.slice(0, 5), priority: rule.priority,
    description: rule.description, max_duration: rule.max_duration, reminders: rule.reminders ?? {}, exception_dates: rule.exception_dates ?? [],
  } : blank(today));
  const [pending, start] = useTransition();
  const set = (p: Partial<RuleInput>) => setV((x) => ({ ...x, ...p }));
  const save = () => start(async () => {
    const res = await saveRule(rule?.id ?? null, v, { scope: "all" });
    if (!res.ok) return void toast.error(res.error);
    toast.success(rule ? "Series updated. Past occurrences keep their records." : "Recurring activity created");
    onClose();
  });
  const groups = CATEGORY_GROUPS.map((g) => ({ ...g, cats: categories.filter((c) => c.group_key === g.value) })).filter((g) => g.cats.length);
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>{rule ? "Edit recurring activity" : "New recurring activity"}</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Title" htmlFor="r-title" className="sm:col-span-2"><TextInput id="r-title" value={v.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} /></Field>
          <Field label="Type" htmlFor="r-kind">
            <NativeSelect id="r-kind" value={v.kind} onChange={(e) => set({ kind: e.target.value as RuleInput["kind"] })}>
              {ACTIVITY_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Category" htmlFor="r-cat">
            <NativeSelect id="r-cat" value={v.category_id ?? ""} onChange={(e) => set({ category_id: e.target.value || null })}>
              <option value="">Uncategorised</option>
              {groups.map((g) => <optgroup key={g.value} label={g.label}>{g.cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}
            </NativeSelect>
          </Field>
          <Field label="Start" htmlFor="r-start"><TextInput id="r-start" type="time" value={v.start_time} onChange={(e) => set({ start_time: e.target.value })} /></Field>
          <Field label="End" htmlFor="r-end" hint="Earlier than the start = ends the next day."><TextInput id="r-end" type="time" value={v.end_time} onChange={(e) => set({ end_time: e.target.value })} /></Field>
          <Field label="Repeats" htmlFor="r-type">
            <NativeSelect id="r-type" value={v.recurrence_type} onChange={(e) => set({ recurrence_type: e.target.value as RuleInput["recurrence_type"] })}>
              {RECURRENCE_TYPES.filter((r) => r.value !== "once").map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </NativeSelect>
          </Field>
          {(v.recurrence_type === "weekly" || v.recurrence_type === "interval") && (
            <Field label={v.recurrence_type === "weekly" ? "Every N weeks" : "Every N days"} htmlFor="r-int">
              <TextInput id="r-int" type="number" min={1} max={52} value={v.interval} onChange={(e) => set({ interval: Math.max(1, Number(e.target.value) || 1) })} />
            </Field>
          )}
          {v.recurrence_type === "weekly" && (
            <div className="sm:col-span-2"><ChipsInput options={WEEKDAYS.map((w, i) => ({ value: String(i), label: w }))} value={v.weekdays.map(String)} onChange={(x) => set({ weekdays: x.map(Number) })} /></div>
          )}
          <Field label="From" htmlFor="r-from"><TextInput id="r-from" type="date" value={v.start_date} onChange={(e) => set({ start_date: e.target.value })} /></Field>
          <Field label="Until (optional)" htmlFor="r-until"><TextInput id="r-until" type="date" value={v.end_date ?? ""} onChange={(e) => set({ end_date: e.target.value || null })} /></Field>
          <Field label="Priority" htmlFor="r-pri">
            <NativeSelect id="r-pri" value={v.priority} onChange={(e) => set({ priority: e.target.value as RuleInput["priority"] })}>
              {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </NativeSelect>
          </Field>
          {v.kind === "femdom_planned" && (
            <Field label="Maximum duration (min)" htmlFor="r-max"><TextInput id="r-max" type="number" min={1} max={1440} value={v.max_duration ?? ""} onChange={(e) => set({ max_duration: e.target.value ? Number(e.target.value) : null })} /></Field>
          )}
        </div>
        {v.kind === "femdom_planned" && <p className="text-xs text-muted-foreground">A recurring plan never creates a session record by itself; each occurrence stays optional.</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={pending} onClick={save}>{pending ? "Saving…" : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ExceptionAdder({ rule }: { rule: RecurringRule }) {
  const [date, setDate] = useState("");
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex items-center gap-1">
      <TextInput type="date" aria-label={`Skip ${rule.title} on`} className="h-8 w-40" value={date} onChange={(e) => setDate(e.target.value)} />
      <Button size="sm" variant="outline" disabled={!date || pending} onClick={() => start(async () => {
        const res = await addRuleException(rule.id, date);
        if (!res.ok) return void toast.error(res.error);
        toast.success(`Skipped on ${formatDate(date)}`);
        setDate("");
      })}><CalendarX aria-hidden /> Add exception</Button>
    </span>
  );
}

function RuleList({ rules, categories, today }: { rules: RecurringRule[]; categories: ActivityCategory[]; today: ISODate }) {
  const [editing, setEditing] = useState<RecurringRule | "new" | null>(null);
  const [, start] = useTransition();
  const cat = (id: string | null) => categories.find((c) => c.id === id);
  return (
    <>
      <div className="flex justify-end"><Button onClick={() => setEditing("new")}><Plus aria-hidden /> New recurring activity</Button></div>
      {rules.length === 0 ? (
        <EmptyState title="No recurring activities yet" description="Create one here, from the planner (choose Repeat), or start from your historical routine." />
      ) : (
        <ul className="space-y-2">
          {rules.map((r) => {
            const c = cat(r.category_id);
            return (
              <li key={r.id} className="rounded-xl border bg-card p-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="size-3 rounded-sm" style={{ background: c?.color ?? "var(--muted-foreground)" }} aria-hidden />
                  <span className="font-medium">{r.title}</span>
                  <span className="text-sm text-muted-foreground tabular">{r.start_time.slice(0, 5)}–{r.end_time.slice(0, 5)}</span>
                  <span className="text-sm">{describeRule(r)}</span>
                  {c && <Badge variant="secondary">{c.name}</Badge>}
                  {r.kind === "femdom_planned" && <Badge variant="outline">optional session</Badge>}
                  {!r.enabled && <Badge variant="outline">paused</Badge>}
                  <span className="ml-auto flex items-center gap-1">
                    <label className="mr-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <input type="checkbox" checked={r.enabled} onChange={(e) => start(async () => {
                        const res = await setRuleEnabled(r.id, e.target.checked);
                        if (!res.ok) toast.error(res.error); else toast.success(e.target.checked ? "Resumed" : "Paused; future untouched occurrences removed");
                      })} /> Active
                    </label>
                    <Button size="icon-sm" variant="ghost" aria-label={`Edit ${r.title}`} onClick={() => setEditing(r)}><Pencil /></Button>
                    <DeleteButton action={() => deleteRule(r.id)} what={`the series “${r.title}” (past occurrences are kept)`} size="icon-sm" />
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>From {formatDate(r.start_date)}{r.end_date ? ` until ${formatDate(r.end_date)}` : ""}</span>
                  {r.exception_dates.length > 0 && <span>· Exceptions: {r.exception_dates.map((d) => formatDate(d, "d MMM")).join(", ")}</span>}
                  <span className="ml-auto"><ExceptionAdder rule={r} /></span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing && <RuleDialog open onClose={() => setEditing(null)} rule={editing === "new" ? null : editing} categories={categories} today={today} />}
    </>
  );
}

async function load() {
  const [{ today }, rules, categories] = await Promise.all([getContext(), getRules(), getCategories()]);
  return (
    <div className="space-y-4">
      <PageHeader title="Recurring activities" description="Every series in your routine. Editing a series updates its future, untouched occurrences; past ones keep what was recorded." actions={<PlannerLinks />} />
      <Section title="Series" description="Add exceptions for holidays, appointments and unusual work or study days.">
        <RuleList rules={rules} categories={categories} today={today} />
      </Section>
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title="Recurring activities" />;
}
