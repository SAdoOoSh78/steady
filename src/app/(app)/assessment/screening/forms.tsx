"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, NativeSelect, TextArea, TextInput } from "@/components/form-controls";
import { cn } from "@/lib/utils";
import {
  EXTERNAL_INSTRUMENTS, INSTRUMENTS, PROFESSIONAL_OUTCOMES, PROFESSIONAL_ROLES, scoreExternal,
  type ExternalKey, type ProfessionalOutcome, type ValidatedKey,
} from "@/lib/instruments";
import { saveExternalScreening, saveProfessional, saveValidatedScreening } from "@/app/actions/screening";
import type { Screening } from "@/lib/types";

const draftKey = (k: string) => `steady:screening-draft:${k}`;

/** A validated questionnaire: verbatim items, one tap per answer, draft kept on this device until saved. */
export function ValidatedForm({ instrument, today, existing }: { instrument: ValidatedKey; today: string; existing?: Screening | null }) {
  const inst = INSTRUMENTS[instrument];
  const router = useRouter();
  const [pending, start] = useTransition();
  const [answers, setAnswers] = useState<Record<string, number>>(() => {
    if (existing) return { ...existing.answers };
    if (typeof window === "undefined") return {};
    try { return JSON.parse(localStorage.getItem(draftKey(instrument)) ?? "{}"); } catch { return {}; }
  });
  const [date, setDate] = useState(existing?.completed_on ?? today);
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [showMissing, setShowMissing] = useState(false);

  useEffect(() => {
    if (!existing) localStorage.setItem(draftKey(instrument), JSON.stringify(answers));
  }, [answers, existing, instrument]);

  const answered = inst.items.filter((i) => answers[i.id] != null).length;
  const complete = answered === inst.items.length;
  const firstMissing = inst.items.find((i) => answers[i.id] == null)?.id;

  const set = (id: string, v: number) => {
    setAnswers((a) => ({ ...a, [id]: v }));
    // Move focus to the next unanswered item for fast keyboard and touch entry.
    const idx = inst.items.findIndex((i) => i.id === id);
    const next = inst.items.slice(idx + 1).find((i) => answers[i.id] == null);
    if (next) requestAnimationFrame(() => document.getElementById(`q-${next.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }));
  };

  const submit = () => {
    if (!complete) {
      setShowMissing(true);
      if (firstMissing) document.getElementById(`q-${firstMissing}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
      return void toast.error(`${inst.items.length - answered} item(s) still unanswered. The published scoring needs every item.`);
    }
    start(async () => {
      const res = await saveValidatedScreening(existing?.id ?? null, { instrument, completed_on: date, answers, notes });
      if (!res.ok) return void toast.error(res.error);
      localStorage.removeItem(draftKey(instrument));
      toast.success(`${inst.short} saved: ${res.data.total}`);
      router.push(`/assessment/screening/view?id=${res.data.id}`);
    });
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border bg-card p-4 shadow-card">
        <p className="text-[0.95rem] leading-relaxed font-medium">{inst.instructions}</p>
        {!inst.instructionsVerbatim && inst.instructionNote && <p className="mt-2 text-xs text-muted-foreground">{inst.instructionNote}</p>}
        {inst.itemOrderNote && <p className="mt-1 text-xs text-muted-foreground">{inst.itemOrderNote}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Field label="Completed on" htmlFor="sc-date" className="w-44"><TextInput id="sc-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} /></Field>
          {!existing && answered > 0 && (
            <Button type="button" variant="ghost" size="sm" className="mt-5" onClick={() => { setAnswers({}); setShowMissing(false); }}>
              <RotateCcw aria-hidden /> Clear answers
            </Button>
          )}
        </div>
      </div>

      <ol className="space-y-3">
        {inst.items.map((item, idx) => {
          const factor = inst.factors?.find((f) => f.key === item.factor);
          const head = factor && (idx === 0 || inst.items[idx - 1].factor !== item.factor) ? factor : null;
          const missing = showMissing && answers[item.id] == null;
          return (
            <li key={item.id} id={`q-${item.id}`} className="scroll-mt-24">
              {head && <div className="mt-5 mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{head.label} <span className="font-normal normal-case">— {head.meaning}</span></div>}
              <div className={cn("rounded-xl border bg-card p-4 shadow-card", missing && "border-destructive/60 ring-1 ring-destructive/30")}>
                <div className="flex gap-3">
                  <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold tabular">{idx + 1}</span>
                  <p id={`l-${item.id}`} className="text-sm leading-relaxed">{item.text}</p>
                </div>
                <div role="radiogroup" aria-labelledby={`l-${item.id}`} className="mt-3 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${inst.scale.length}, minmax(0, 1fr))` }}>
                  {inst.scale.map((o) => {
                    const on = answers[item.id] === o.value;
                    return (
                      <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => set(item.id, o.value)}
                        className={cn("flex min-h-11 flex-col items-center justify-center rounded-lg border px-1 py-1.5 text-xs transition-colors",
                          on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:border-primary/50 hover:bg-accent")}>
                        <span className="font-semibold tabular">{o.value}</span>
                        {o.label !== String(o.value) && <span className={cn("leading-tight", !on && "text-muted-foreground")}>{o.label}</span>}
                      </button>
                    );
                  })}
                </div>
                {missing && <p className="mt-2 text-xs text-destructive">Please answer this item.</p>}
              </div>
            </li>
          );
        })}
      </ol>

      <Field label="Notes (optional)" htmlFor="sc-notes"><TextArea id="sc-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Context you want to remember, e.g. what was going on these months." /></Field>

      <div className="sticky bottom-20 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card/95 px-4 py-3 shadow-lg backdrop-blur lg:bottom-4">
        <div className="min-w-40 flex-1">
          <div className="text-xs text-muted-foreground">{answered} of {inst.items.length} answered{!existing && answered > 0 && !complete ? " · draft kept on this device" : ""}</div>
          <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(answered / inst.items.length) * 100}%` }} /></div>
        </div>
        <Button onClick={submit} disabled={pending}>{pending ? "Scoring…" : complete ? <><Check aria-hidden /> Save and score</> : "Save and score"}</Button>
      </div>
    </div>
  );
}

/** Total of a recognised instrument completed elsewhere. */
export function ExternalForm({ today, existing }: { today: string; existing?: Screening | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const initialKey: ExternalKey = existing ? (existing.instrument === "ppcs18" ? "ppcs18" : "other") : "ppcs18";
  const [key, setKey] = useState<ExternalKey>(initialKey);
  const [name, setName] = useState(existing && initialKey === "other" ? existing.instrument : "");
  const [date, setDate] = useState(existing?.completed_on ?? today);
  const [total, setTotal] = useState(existing?.total == null ? "" : String(existing.total));
  const [cutoff, setCutoff] = useState(existing?.cutoff == null || initialKey === "ppcs18" ? "" : String(existing.cutoff));
  const [source, setSource] = useState("");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const inst = EXTERNAL_INSTRUMENTS[key];
  const preview = useMemo(() => (total === "" || Number.isNaN(Number(total)) ? null : scoreExternal(key, Number(total), cutoff === "" ? null : Number(cutoff))), [key, total, cutoff]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await saveExternalScreening(existing?.id ?? null, {
        instrument: key, name, completed_on: date, total: Number(total), cutoff: key === "other" && cutoff !== "" ? Number(cutoff) : null, source, notes,
      });
      if (!res.ok) return void toast.error(res.error);
      toast.success("Result saved");
      router.push("/assessment/screening");
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Instrument" htmlFor="ex-inst">
        <NativeSelect id="ex-inst" value={key} onChange={(e) => setKey(e.target.value as ExternalKey)}>
          <option value="ppcs18">{EXTERNAL_INSTRUMENTS.ppcs18.short} — {EXTERNAL_INSTRUMENTS.ppcs18.name}</option>
          <option value="other">Other recognised instrument</option>
        </NativeSelect>
      </Field>
      <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">{inst.note}{inst.citation && <> Source: {inst.citation}</>}</p>
      {key === "other" && <Field label="Instrument name" htmlFor="ex-name"><TextInput id="ex-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. HBI-19" /></Field>}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Completed on" htmlFor="ex-date"><TextInput id="ex-date" type="date" required value={date} max={today} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Total score" htmlFor="ex-total" hint={inst.range ? `${inst.range[0]}–${inst.range[1]}` : undefined}>
          <TextInput id="ex-total" type="number" inputMode="decimal" required value={total} min={inst.range?.[0] ?? 0} max={inst.range?.[1] ?? 1000} onChange={(e) => setTotal(e.target.value)} />
        </Field>
        {key === "other" ? (
          <Field label="Published cut-off (optional)" htmlFor="ex-cut"><TextInput id="ex-cut" type="number" inputMode="decimal" value={cutoff} onChange={(e) => setCutoff(e.target.value)} /></Field>
        ) : (
          <Field label="Cut-off"><div className="flex h-9 items-center text-sm">{inst.cutoff} or higher</div></Field>
        )}
      </div>
      {key === "other" && <Field label="Source (citation or link)" htmlFor="ex-src"><TextInput id="ex-src" value={source} onChange={(e) => setSource(e.target.value)} /></Field>}
      <Field label="Notes (optional)" htmlFor="ex-notes"><TextArea id="ex-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      {preview && <p className={cn("rounded-lg border px-3 py-2 text-sm", preview.problem && "border-destructive/50 text-destructive")}>{preview.problem ?? preview.interpretation}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : existing ? "Save changes" : "Save result"}</Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
      </div>
    </form>
  );
}

/** Outcome of an assessment by a professional, exactly as the user reports it. */
export function ProfessionalForm({ today, existing }: { today: string; existing?: Screening | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [date, setDate] = useState(existing?.completed_on ?? today);
  const [role, setRole] = useState(existing?.professional_role ?? "");
  const [outcome, setOutcome] = useState<ProfessionalOutcome>(existing?.outcome ?? "ongoing");
  const [diagnosis, setDiagnosis] = useState(existing?.diagnosis ?? "");
  const [notes, setNotes] = useState(existing?.notes ?? "");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await saveProfessional(existing?.id ?? null, { completed_on: date, professional_role: role, outcome, diagnosis, notes });
      if (!res.ok) return void toast.error(res.error);
      toast.success("Professional assessment saved");
      router.push("/assessment/screening");
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date of the assessment" htmlFor="pr-date"><TextInput id="pr-date" type="date" required value={date} max={today} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Assessed by" htmlFor="pr-role">
          <NativeSelect id="pr-role" required value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">Choose…</option>
            {PROFESSIONAL_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </NativeSelect>
        </Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Outcome</legend>
        <div role="radiogroup" className="grid gap-2 sm:grid-cols-2">
          {PROFESSIONAL_OUTCOMES.map((o) => (
            <button key={o.value} type="button" role="radio" aria-checked={outcome === o.value} onClick={() => setOutcome(o.value)}
              className={cn("rounded-lg border px-3 py-2 text-left text-sm transition-colors", outcome === o.value ? "border-primary bg-primary/10 font-medium" : "hover:bg-accent")}>
              {o.label}
            </button>
          ))}
        </div>
      </fieldset>
      <Field label="Diagnosis or conclusion, in the professional's words (optional)" htmlFor="pr-dx" hint="e.g. “6C72 Compulsive sexual behaviour disorder” or “no disorder; high but unproblematic interest”.">
        <TextInput id="pr-dx" value={diagnosis} maxLength={200} onChange={(e) => setDiagnosis(e.target.value)} />
      </Field>
      <Field label="Notes (optional)" htmlFor="pr-notes"><TextArea id="pr-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Recommendations, follow-up, what you want to remember." /></Field>
      <p className="text-xs text-muted-foreground">This is stored as you enter it. The app does not check, interpret or change a professional&apos;s conclusion, and never combines it with its own estimate.</p>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : existing ? "Save changes" : "Save"}</Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
      </div>
    </form>
  );
}
