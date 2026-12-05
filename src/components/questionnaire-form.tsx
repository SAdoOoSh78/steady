"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveDependency, saveEmotional, saveFunctional, saveIdentity } from "@/app/actions/assessments";
import { DEPENDENCY, EMOTIONAL, FUNCTIONAL, IDENTITY, type Questionnaire } from "@/lib/questionnaires";
import { Button } from "@/components/ui/button";
import { Field, FormSection, ScaleInput, TextArea, TextInput } from "@/components/form-controls";

const CONFIG = {
  emotional: { q: EMOTIONAL, save: saveEmotional, back: "/attachment" },
  identity: { q: IDENTITY, save: saveIdentity, back: "/identity" },
  dependency: { q: DEPENDENCY, save: saveDependency, back: "/identity" },
  functional: { q: FUNCTIONAL, save: null, back: "/impact" },
} as const;

export type QuestionnaireKind = keyof typeof CONFIG;

function required(q: Questionnaire, na: string[]) {
  return q.groups.filter((g) => !g.optional && !na.includes(g.id)).flatMap((g) => g.items.map((i) => i.id));
}

export function QuestionnaireForm({ kind, today }: { kind: QuestionnaireKind; today: string }) {
  const { q, save, back } = CONFIG[kind];
  const router = useRouter();
  const [pending, start] = useTransition();
  const [date, setDate] = useState(today);
  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  const [na, setNa] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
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
        ? await saveFunctional({ assessment_date: date, answers: clean, notApplicable: na as ("education" | "work")[], notes: notes || null })
        : await save!({ assessment_date: date, answers: clean });
      if (!res.ok) return void toast.error(res.error);
      toast.success("Assessment saved");
      router.push(back);
    });
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">{q.intro}</div>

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
              <div key={it.id} className="space-y-1.5">
                <div className="text-sm">{it.text}</div>
                <ScaleInput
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

      <div className="sticky bottom-20 z-10 flex items-center gap-3 rounded-xl border bg-background/95 p-3 backdrop-blur lg:bottom-4">
        <Button onClick={submit} disabled={pending}>{pending ? "Saving…" : "Save assessment"}</Button>
        <Button variant="outline" onClick={() => router.push(back)}>Cancel</Button>
        <span className="ml-auto text-xs text-muted-foreground tabular">{answered}/{req.length}</span>
      </div>
    </div>
  );
}
