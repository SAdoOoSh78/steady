"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { runAiAnalysis } from "@/app/actions/ai";
import { Button } from "@/components/ui/button";
import { Field, NativeSelect, TextArea } from "@/components/form-controls";

const PRESETS = [
  "Which days have the highest consumption?",
  "Which triggers are most frequently associated with urges?",
  "Are gooning sessions associated with stronger post-session emptiness?",
  "Is emotional attachment increasing or decreasing?",
  "Does difficulty stopping correlate with session duration?",
  "Is sleep worse during periods of increased consumption?",
  "Are my personal control goals being maintained?",
  "Is everyday functioning improving?",
];

export function AiForm() {
  const router = useRouter();
  const [question, setQuestion] = useState(PRESETS[0]);
  const [range, setRange] = useState<"30d" | "90d" | "6m" | "12m" | "all">("90d");
  const [answer, setAnswer] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button key={p} type="button" onClick={() => setQuestion(p)} className="rounded-full border px-3 py-1 text-xs hover:bg-muted">{p}</button>
        ))}
      </div>
      <Field label="Question" htmlFor="q"><TextArea id="q" rows={2} maxLength={1000} value={question} onChange={(e) => setQuestion(e.target.value)} /></Field>
      <Field label="Period" htmlFor="r" className="max-w-48">
        <NativeSelect id="r" value={range} onChange={(e) => setRange(e.target.value as typeof range)}>
          <option value="30d">Last 30 days</option><option value="90d">Last 90 days</option><option value="6m">Last 6 months</option><option value="12m">Last 12 months</option><option value="all">All time</option>
        </NativeSelect>
      </Field>
      <Button disabled={pending || question.trim().length < 3} onClick={() => start(async () => {
        setAnswer(null);
        const res = await runAiAnalysis({ question, range });
        if (!res.ok) return void toast.error(res.error);
        setAnswer(res.data.response);
        router.refresh();
      })}>{pending ? "Analysing… (this can take a minute)" : "Analyse"}</Button>
      {answer && <div className="whitespace-pre-wrap rounded-xl border bg-card p-4 text-sm leading-relaxed">{answer}</div>}
    </div>
  );
}
