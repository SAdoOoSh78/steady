"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveDependency, saveEmotional, saveFunctional, saveIdentity } from "@/app/actions/assessments";
import { DEPENDENCY, EMOTIONAL, FUNCTIONAL, IDENTITY, type Questionnaire } from "@/lib/questionnaires";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, FormSection, ScaleInput, TextArea, TextInput } from "@/components/form-controls";
import { TemplatePicker } from "@/components/template-picker";
import type { Template } from "@/lib/types";

const CONFIG = {
  emotional: { q: EMOTIONAL, save: saveEmotional, back: "/attachment" },
  identity: { q: IDENTITY, save: saveIdentity, back: "/identity" },
  dependency: { q: DEPENDENCY, save: saveDependency, back: "/dependency" },
  functional: { q: FUNCTIONAL, save: null, back: "/impact" },
} as const;

export type QuestionnaireKind = keyof typeof CONFIG;

function required(q: Questionnaire, na: string[]) {
  return q.groups.filter((g) => !g.optional && !na.includes(g.id)).flatMap((g) => g.items.map((i) => i.id));
}

export interface QuestionnaireInitial {
  id: string;
  date: string;
  answers: Record<string, number>;
  notApplicable?: string[];
  notes?: string | null;
}

export function QuestionnaireForm({ kind, today, edit, previous, templates = [] }: {
  kind: QuestionnaireKind;
  today: string;
  /** Correcting an earlier assessment: its scores are recomputed from the corrected answers. */
  edit?: QuestionnaireInitial | null;
  /** Answers of the latest assessment, offered as a starting point. */
  previous?: Record<string, number> | null;
  templates?: Template[];
}) {
  const { q, save, back } = CONFIG[kind];
  const router = useRouter();
  const [pending, start] = useTransition();
  const [date, setDate] = useState(edit?.date ?? today);
  const [answers, setAnswers] = useState<Record<string, number | null>>(edit?.answers ?? {});
  const [na, setNa] = useState<string[]>(edit?.notApplicable ?? []);
  const [notes, setNotes] = useState(edit?.notes ?? "");
  const known = new Set(q.groups.flatMap((g) => g.items.map((i) => i.id)));
  const loadAnswers = (a: Record<string, unknown>) => setAnswers(Object.fromEntries(Object.entries(a).filter(([k, v]) => known.has(k) && typeof v === "number")) as Record<string, number>);
  const [showErrors, setShowErrors] = useState(false);

  const req = required(q, na);
  const answered = req.filter((id) => answers[id] != null).length;
  const complete = answered === req.length;

  const submit = () => {
    if (!complete) {
      setShowErrors(true);
      toast.error(`Please answer all ${req.length} required questions (${req.length - answered} left).`);
      return;
    }
    const clean = Object.fromEntries(Object.entries(answers).filter(([, v]) => v != null)) as Record<string, number>;
    start(async () => {
      const res = kind === "functional"
        ? await saveFunctional({ assessment_date: date, answers: clean, notApplicable: na as ("education" | "work")[], notes: notes || null }, edit?.id)
        : await save!({ assessment_date: date, answers: clean }, edit?.id);
      if (!res.ok) return void toast.error(res.error);
      toast.success(edit ? "Assessment corrected; scores recalculated" : "Assessment saved");
      router.push(back);
    });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="rounded-xl border bg-card p-4 text-sm text-muted-foreground shadow-card">{q.intro}</div>
      {!edit && (
        <TemplatePicker kind="assessment" templates={templates.filter((t) => t.payload.questionnaire === kind)}
          onApply={(p) => loadAnswers((p.answers as Record<string, unknown>) ?? {})}
          current={() => ({ questionnaire: kind, answers: Object.fromEntries(Object.entries(answers).filter(([, v]) => v != null)) })}
          extra={previous ? <Button type="button" size="sm" variant="ghost" onClick={() => { loadAnswers(previous); toast.success("Your last answers are filled in — change whatever is different now"); }}>Start from my last answers</Button> : undefined}
        />
      )}
      {edit && <div className="rounded-xl border border-dashed p-3 text-sm text-muted-foreground">Correcting the assessment of {edit.date}. Use this for mistakes; to record a change over time, save a new assessment instead so the history stays complete.</div>}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <Field label="Assessment date" htmlFor="adate" className="w-48">
          <TextInput id="adate" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <div className="text-sm text-muted-foreground tabular" aria-live="polite">{answered} of {req.length} answered</div>
      </div>

      {q.groups.map((g) => {
        const isNa = na.includes(g.id);
        return (
          <FormSection key={g.id} title={g.title + (g.optional ? " (optional)" : "")} description={g.description}>
            {g.allowNotApplicable && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="size-4" checked={isNa} onChange={(e) => setNa(e.target.checked ? [...na, g.id] : na.filter((x) => x !== g.id))} />
                Not applicable to me right now
              </label>
            )}
            {!isNa && g.items.map((it) => (
              <div key={it.id} className={cn("space-y-2 rounded-lg p-2 -mx-2", showErrors && !g.optional && answers[it.id] == null && "bg-destructive/5")}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm">{it.text}</span>
                  <span className={cn("shrink-0 text-sm tabular", answers[it.id] == null ? "text-muted-foreground" : "font-semibold")}>{answers[it.id] == null ? "—" : answers[it.id]}</span>
                </div>
                <ScaleInput
                  anchors={!!(it.low || it.high)}
                  label={it.text}
                  value={answers[it.id] ?? null}
                  onChange={(v) => setAnswers((a) => ({ ...a, [it.id]: v }))}
                  invalid={showErrors && !g.optional && answers[it.id] == null}
                  low={it.low}
                  high={it.high}
                />
              </div>
            ))}
          </FormSection>
        );
      })}

      {kind === "functional" && (
        <FormSection title="Notes (optional)">
          <TextArea aria-label="Notes" maxLength={4000} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </FormSection>
      )}

      <div className="sticky bottom-20 z-10 flex flex-wrap items-center gap-3 rounded-xl border bg-card/95 p-3 shadow-lg backdrop-blur lg:bottom-4">
        <Button onClick={submit} disabled={pending}>{pending ? "Saving…" : edit ? "Save correction" : "Save assessment"}</Button>
        <Button variant="outline" onClick={() => router.push(back)}>Cancel</Button>
        <div className="ml-auto flex min-w-32 flex-1 items-center gap-2 sm:max-w-56">
          <div className="h-1.5 flex-1 rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${req.length ? (answered / req.length) * 100 : 0}%` }} /></div>
          <span className="text-xs text-muted-foreground tabular">{answered}/{req.length}</span>
        </div>
      </div>
    </div>
  );
}
