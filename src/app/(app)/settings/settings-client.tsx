"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { deleteAllMyData, saveReminder, saveSettings } from "@/app/actions/settings";
import { settingsSchema, type SettingsInput } from "@/lib/validation";
import { REMINDER_TYPES, WEEKDAYS } from "@/lib/domain";
import type { Reminder } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FormSection, NativeSelect, NumberField, SwitchRow, TextInput } from "@/components/form-controls";

export function SettingsForm({ initial }: { initial: SettingsInput }) {
  const router = useRouter();
  const { setTheme } = useTheme();
  const [pending, start] = useTransition();
  const zones = useMemo(() => Intl.supportedValuesOf("timeZone"), []);
  const { control, register, handleSubmit, formState: { errors } } = useForm<SettingsInput>({ resolver: zodResolver(settingsSchema), defaultValues: initial });

  return (
    <form noValidate className="space-y-5" onSubmit={handleSubmit((v) => start(async () => {
      const res = await saveSettings(v);
      if (!res.ok) return void toast.error(res.error);
      setTheme(v.preferred_theme);
      toast.success("Settings saved");
      router.refresh();
    }))}>
      <FormSection title="Profile">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Timezone" htmlFor="timezone" error={errors.timezone?.message} hint="All days, weeks and times use this timezone.">
            <NativeSelect id="timezone" {...register("timezone")}>{zones.map((z) => <option key={z} value={z}>{z}</option>)}</NativeSelect>
          </Field>
          <Field label="Theme" htmlFor="preferred_theme">
            <NativeSelect id="preferred_theme" {...register("preferred_theme")}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></NativeSelect>
          </Field>
        </div>
      </FormSection>

      <FormSection title="Estimated assessment rules" description="Minimum observation requirements before an estimated category is assigned or changed.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <NumberField control={control} name="assessmentWindowDays" label="Look-back window" suffix="days" min={14} max={90} />
          <NumberField control={control} name="minCheckins" label="Minimum check-ins" min={1} max={90} />
          <NumberField control={control} name="minObservedDays" label="Minimum recorded days" min={1} max={90} />
          <NumberField control={control} name="minDimensions" label="Minimum dimensions (of 14)" min={3} max={14} />
          <NumberField control={control} name="questionnaireMaxAgeDays" label="Questionnaire max age" suffix="days" min={7} max={180} />
          <NumberField control={control} name="minDaysBetweenLevelChanges" label="Days between category changes" min={0} max={90} />
          <NumberField control={control} name="levelHysteresis" label="Boundary margin" suffix="points" min={0} max={10} step={0.5} />
          <NumberField control={control} name="consumptionCeilingMinutes" label="Daily volume ceiling" suffix="min" min={30} max={1440} hint="Average daily minutes that count as 100 for consumption intensity." />
        </div>
      </FormSection>

      <div id="privacy" className="scroll-mt-20">
        <FormSection title="Privacy" description="Nothing leaves this app's database unless you allow it here.">
          <Controller control={control} name="aiConsent" render={({ field }) => (
            <SwitchRow
              label="Allow AI analysis"
              hint="When on, the AI analysis page can send aggregated statistics (never notes or free text) to Anthropic's Claude API when you ask a question. Off by default."
              checked={field.value}
              onChange={field.onChange}
            />
          )} />
          <Controller control={control} name="retentionDays" render={({ field, fieldState }) => (
            <Field label="Data retention" htmlFor="retention" error={fieldState.error?.message} hint="Older records are permanently deleted when you save, and whenever settings are saved again.">
              <NativeSelect id="retention" value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)} className="max-w-64">
                <option value="">Keep everything</option>
                <option value={90}>Keep 90 days</option>
                <option value={180}>Keep 6 months</option>
                <option value={365}>Keep 1 year</option>
                <option value={730}>Keep 2 years</option>
              </NativeSelect>
            </Field>
          )} />
        </FormSection>
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save settings"}</Button>
    </form>
  );
}

const noop = () => () => {};

export function RemindersForm({ reminders }: { reminders: Reminder[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const initial = Object.fromEntries(REMINDER_TYPES.map((t) => {
    const r = reminders.find((x) => x.reminder_type === t.value);
    return [t.value, { enabled: r?.enabled ?? false, time: r?.reminder_time.slice(0, 5) ?? t.defaultTime, weekdays: r?.weekdays ?? [0, 1, 2, 3, 4, 5, 6], label: r?.label ?? "" }];
  }));
  const [state, setState] = useState(initial);
  const browserPerm = useSyncExternalStore(noop, () => (typeof Notification === "undefined" ? "unsupported" : Notification.permission), () => "unsupported");
  const [override, setPerm] = useState<string | null>(null);
  const perm = override ?? browserPerm;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-muted-foreground">System notifications: {perm === "granted" ? "allowed" : perm === "denied" ? "blocked in browser settings" : perm === "unsupported" ? "not supported here" : "not allowed yet"}</span>
        {perm === "default" && <Button size="sm" variant="outline" onClick={async () => setPerm(await Notification.requestPermission())}>Allow notifications</Button>}
      </div>
      <p className="text-xs text-muted-foreground">Reminders fire while Steady is open or installed and recently used; otherwise they appear the next time you open it. Text is your own label, so keep it neutral.</p>
      <ul className="divide-y">
        {REMINDER_TYPES.map((t) => {
          const s = state[t.value];
          const set = (patch: Partial<typeof s>) => setState((x) => ({ ...x, [t.value]: { ...x[t.value], ...patch } }));
          return (
            <li key={t.value} className="space-y-2 py-3">
              <SwitchRow label={t.label} checked={s.enabled} onChange={(v) => set({ enabled: v })} />
              {s.enabled && (
                <div className="flex flex-wrap items-end gap-3">
                  <Field label="Time" className="w-32"><TextInput type="time" value={s.time} onChange={(e) => set({ time: e.target.value })} /></Field>
                  <Field label="Notification text" className="min-w-48 flex-1"><TextInput maxLength={80} placeholder={t.defaultText} value={s.label} onChange={(e) => set({ label: e.target.value })} /></Field>
                  <div className="flex gap-1">
                    {WEEKDAYS.map((d, i) => (
                      <button key={d} type="button" aria-pressed={s.weekdays.includes(i)} onClick={() => set({ weekdays: s.weekdays.includes(i) ? s.weekdays.filter((x: number) => x !== i) : [...s.weekdays, i].sort() })}
                        className={cn("size-8 rounded-md border text-[11px]", s.weekdays.includes(i) && "border-primary bg-primary text-primary-foreground")}>{d.slice(0, 2)}</button>
                    ))}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <Button variant="outline" disabled={pending} onClick={() => start(async () => {
        for (const t of REMINDER_TYPES) {
          const s = state[t.value];
          const existed = reminders.some((r) => r.reminder_type === t.value);
          if (!s.enabled && !existed) continue;
          const res = await saveReminder({ reminder_type: t.value, reminder_time: s.time, weekdays: s.weekdays.length ? s.weekdays : [0, 1, 2, 3, 4, 5, 6], label: s.label || null, enabled: s.enabled });
          if (!res.ok) return void toast.error(res.error);
        }
        toast.success("Reminders saved");
        router.refresh();
      })}>{pending ? "Saving…" : "Save reminders"}</Button>
    </div>
  );
}

export function DeleteAllData() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <Button variant="destructive" onClick={() => setOpen(true)}>Delete all my Steady data</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete all data permanently?</DialogTitle>
            <DialogDescription>Every session, check-in, urge, assessment, goal, reminder and setting is deleted, then you are signed out. Download an export first if you want a copy. Type DELETE to confirm.</DialogDescription>
          </DialogHeader>
          <TextInput value={text} onChange={(e) => setText(e.target.value)} aria-label="Type DELETE to confirm" autoComplete="off" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="destructive" disabled={pending || text !== "DELETE"} onClick={() => start(async () => {
              const res = await deleteAllMyData(text);
              if (res && !res.ok) toast.error(res.error);
            })}>{pending ? "Deleting…" : "Delete everything"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
