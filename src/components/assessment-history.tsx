// History table for questionnaire assessments: scores per row and the full answers on demand.
// History is kept; individual rows can be deleted only if they were entered by mistake.

import type { Questionnaire } from "@/lib/questionnaires";
import { formatDate } from "@/lib/dates";
import { deleteRecord } from "@/app/actions/records";
import { DeleteButton } from "@/components/delete-button";
import { LinkButton } from "@/components/page";

const EDIT_PATH = { emotional: "/attachment/new", identity: "/identity/new", dependency: "/dependency/new", functional: "/impact/new" } as const;

export function AssessmentHistory<T extends { id: string; assessment_date: string; created_at: string }>({
  rows, columns, questionnaire, getAnswers, kind,
}: {
  rows: T[];
  columns: { label: string; get: (r: T) => number | null | undefined; digits?: number }[];
  questionnaire: Questionnaire;
  getAnswers: (r: T) => Record<string, number>;
  kind: "emotional" | "identity" | "dependency" | "functional";
}) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">No assessments yet.</p>;
  return (
    <div className="space-y-2">
      {rows.map((r) => {
        const a = getAnswers(r);
        return (
          <details key={r.id} className="rounded-lg border">
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-5 gap-y-1 px-3 py-2.5 text-sm">
              <span className="font-medium">{formatDate(r.assessment_date)}</span>
              {columns.map((c) => {
                const v = c.get(r);
                return (
                  <span key={c.label} className="text-muted-foreground">
                    {c.label}: <span className="font-medium text-foreground tabular">{v == null ? "—" : Number(v).toFixed(c.digits ?? 1)}</span>
                  </span>
                );
              })}
            </summary>
            <div className="border-t px-3 py-3">
              {questionnaire.groups.map((g) => {
                const items = g.items.filter((i) => a[i.id] != null);
                if (!items.length) return null;
                return (
                  <div key={g.id} className="mb-3">
                    <div className="mb-1 text-xs font-medium text-muted-foreground">{g.title}</div>
                    <ul className="space-y-0.5 text-sm">
                      {items.map((i) => (
                        <li key={i.id} className="flex justify-between gap-4"><span>{i.text}</span><span className="tabular">{a[i.id]}</span></li>
                      ))}
                    </ul>
                  </div>
                );
              })}
              <div className="flex gap-2">
                <LinkButton href={`${EDIT_PATH[kind]}?edit=${r.id}`} variant="outline" size="sm">Correct answers</LinkButton>
                <DeleteButton action={deleteRecord.bind(null, kind, r.id)} what="this assessment" />
              </div>
            </div>
          </details>
        );
      })}
    </div>
  );
}
