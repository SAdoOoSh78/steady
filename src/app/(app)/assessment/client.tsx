"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { runSelfAssessment } from "@/app/actions/assessments";
import { Button } from "@/components/ui/button";
import { TimeChart } from "@/components/charts";
import { NativeSelect } from "@/components/form-controls";
import { formatDate, monthStart, quarterStart, weekStart, yearStart } from "@/lib/dates";
import { categoryOf, CATEGORY_NAME, DIMENSIONS, dimensionScoresOf, directionOf, type DimensionKey } from "@/lib/analytics/severity";
import { round } from "@/lib/analytics/stats";
import { SERIES } from "@/lib/domain";
import { cn } from "@/lib/utils";
import type { SeverityAssessment } from "@/lib/types";

export function RunAssessmentButton() {
  const [pending, start] = useTransition();
  return (
    <Button
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await runSelfAssessment();
          if (!res.ok) return void toast.error(res.error);
          toast.success(res.data.level ? "Estimate saved. Earlier estimates are kept." : "Saved. No estimate yet: not enough data.");
        })
      }
    >
      {pending ? "Saving…" : "Save estimated assessment"}
    </Button>
  );
}

type Period = "assessment" | "week" | "month" | "quarter" | "year";
const PERIOD_START: Record<Exclude<Period, "assessment">, (d: string) => string> = { week: weekStart, month: monthStart, quarter: quarterStart, year: yearStart };
const PERIOD_LABEL: Record<Period, (d: string) => string> = {
  assessment: (d) => formatDate(d, "d MMM yy"),
  week: (d) => `w/c ${formatDate(d, "d MMM yy")}`,
  month: (d) => formatDate(d, "MMM yyyy"),
  quarter: (d) => `Q${Math.floor(Number(d.slice(5, 7)) / 3) + 1} ${d.slice(0, 4)}`,
  year: (d) => d.slice(0, 4),
};

const DIR_LABEL = { improving: "improving", worsening: "worsening", stable: "stable", higher: "higher", lower: "lower", unknown: "—" } as const;
const DIR_CLASS = { improving: "text-[color:var(--status-good)]", worsening: "text-[color:var(--status-critical)]", stable: "text-muted-foreground", higher: "text-muted-foreground", lower: "text-muted-foreground", unknown: "text-muted-foreground" } as const;

/** Compares saved estimates across weeks, months, quarters or years (latest estimate in each period). */
export function HistoryComparison({ history }: { history: SeverityAssessment[] }) {
  const [period, setPeriod] = useState<Period>("month");
  const [dims, setDims] = useState<DimensionKey[]>(["loss_of_control", "functional_impairment"]);

  const points = useMemo(() => {
    const asc = [...history].sort((a, b) => a.created_at.localeCompare(b.created_at));
    if (period === "assessment") return asc.map((h) => ({ key: h.assessment_date, row: h }));
    const byPeriod = new Map<string, SeverityAssessment>();
    for (const h of asc) byPeriod.set(PERIOD_START[period](h.assessment_date), h); // later ones win
    return [...byPeriod.entries()].map(([key, row]) => ({ key, row }));
  }, [history, period]);

  const chart = points.map((p) => {
    const s = dimensionScoresOf(p.row);
    return { key: p.key, label: PERIOD_LABEL[period](p.key), overall: p.row.overall_score == null ? null : Number(p.row.overall_score), ...Object.fromEntries(dims.map((d) => [d, s[d]])) };
  });
  const series = [{ key: "overall", label: "Overall", color: SERIES[1] }, ...dims.map((d, i) => ({ key: d, label: DIMENSIONS.find((x) => x.key === d)!.label, color: SERIES[(i + 2) as 2 | 3 | 4] }))];

  const last = points.at(-1)?.row;
  const prev = points.at(-2)?.row;
  const cur = last ? dimensionScoresOf(last) : null;
  const old = prev ? dimensionScoresOf(prev) : null;

  if (!history.length) return <p className="text-sm text-muted-foreground">No saved estimates yet.</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Compare by" className="inline-flex rounded-lg border bg-card p-1">
          {(["assessment", "week", "month", "quarter", "year"] as Period[]).map((p) => (
            <button key={p} role="tab" aria-selected={period === p} onClick={() => setPeriod(p)} className={cn("rounded-md px-2.5 py-1 text-xs text-muted-foreground", period === p && "bg-muted font-medium text-foreground")}>
              {p === "assessment" ? "Each estimate" : p[0].toUpperCase() + p.slice(1)}
            </button>
          ))}
        </div>
        {[0, 1, 2].map((i) => (
          <NativeSelect key={i} aria-label={`Compare dimension ${i + 1}`} className="h-8 w-52" value={dims[i] ?? ""} onChange={(e) => {
            const next = [...dims];
            if (e.target.value) next[i] = e.target.value as DimensionKey; else next.splice(i, 1);
            setDims(next.filter(Boolean).slice(0, 3));
          }}>
            <option value="">{i === 0 ? "No dimension" : "Add a dimension…"}</option>
            {DIMENSIONS.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
          </NativeSelect>
        ))}
      </div>
      <TimeChart title="Estimates over time" description="0–100, one point per period (the latest estimate in it). One shared scale; no second axis." data={chart} series={series} yMax={100} xLabel="Period" />
      {cur && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="py-1 text-left font-medium">Dimension</th>
                <th className="py-1 text-right font-medium">{prev ? PERIOD_LABEL[period](points.at(-2)!.key) : "Previous"}</th>
                <th className="py-1 text-right font-medium">{PERIOD_LABEL[period](points.at(-1)!.key)}</th>
                <th className="py-1 text-right font-medium">Direction</th>
              </tr>
            </thead>
            <tbody>
              {DIMENSIONS.map((d) => {
                const dir = directionOf(d.key, old?.[d.key] ?? null, cur[d.key]);
                return (
                  <tr key={d.key} className="border-t">
                    <td className="py-1.5">{d.label}</td>
                    <td className="py-1.5 text-right tabular">{old?.[d.key] == null ? "—" : round(old[d.key], 0)}</td>
                    <td className="py-1.5 text-right tabular">{cur[d.key] == null ? "—" : round(cur[d.key], 0)}</td>
                    <td className={cn("py-1.5 text-right", DIR_CLASS[dir])}>{DIR_LABEL[dir]}</td>
                  </tr>
                );
              })}
              <tr className="border-t font-medium">
                <td className="py-1.5">Overall category</td>
                <td className="py-1.5 text-right">{prev && categoryOf(prev) ? CATEGORY_NAME[categoryOf(prev)!] : "—"}</td>
                <td className="py-1.5 text-right">{categoryOf(last!) ? CATEGORY_NAME[categoryOf(last!)!] : "—"}</td>
                <td />
              </tr>
            </tbody>
          </table>
          <p className="mt-1 text-[11px] text-muted-foreground">A change of less than 5 points is shown as stable. Emotional, companionship and identity attachment are shown as higher or lower, not better or worse.</p>
        </div>
      )}
    </div>
  );
}
