// Presentational pieces for the assessment pages. Every colour is paired with a
// text label; the category ramp is a single hue (ordered magnitude), not status colours.

import Link from "next/link";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/dates";
import { round } from "@/lib/analytics/stats";
import { CATEGORY_SHORT, categoryForScore, LEVEL_BANDS, NEUTRAL_DIMENSIONS, type ConfidenceLevel, type DimensionDetail, type DimensionKey, type DomainScore } from "@/lib/analytics/severity";
import { CSBD19, INSTRUMENTS } from "@/lib/instruments";
import type { Screening, SeverityCategory } from "@/lib/types";

const SEV_VAR: Record<SeverityCategory, string> = {
  minimal: "var(--sev-1)", mild: "var(--sev-2)", moderate: "var(--sev-3)", high: "var(--sev-4)", very_high: "var(--sev-5)",
};
export const sevColor = (c: SeverityCategory | null | undefined) => (c ? SEV_VAR[c] : "var(--sev-none)");

export function CategoryChip({ category, className, empty = "Not estimated" }: { category: SeverityCategory | null | undefined; className?: string; empty?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border bg-card px-2 py-0.5 text-xs font-medium whitespace-nowrap", !category && "text-muted-foreground", className)}>
      <span aria-hidden className="size-2.5 rounded-full ring-1 ring-foreground/10" style={{ background: sevColor(category) }} />
      {category ? CATEGORY_SHORT[category] : empty}
    </span>
  );
}

const CONF_STEPS: Record<ConfidenceLevel, number> = { none: 0, low: 1, moderate: 2, high: 3 };
export function ConfidencePill({ level, score, className }: { level: ConfidenceLevel | null | undefined; score?: number | null; className?: string }) {
  const lv = level ?? "none";
  const steps = CONF_STEPS[lv];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground", className)} title={score != null ? `Confidence ${score}%` : undefined}>
      <span aria-hidden className="inline-flex items-end gap-0.5">
        {[1, 2, 3].map((i) => <span key={i} className={cn("w-1 rounded-sm", i <= steps ? "bg-primary" : "bg-border")} style={{ height: 4 + i * 3 }} />)}
      </span>
      {lv === "none" ? "no data" : `${lv} confidence`}
    </span>
  );
}

/** 0-100 bar with the category bands marked; optional marker for the previous value. */
export function ScoreBar({ score, category, previous, className, label }: { score: number | null; category?: SeverityCategory | null; previous?: number | null; className?: string; label?: string }) {
  return (
    <div className={cn("relative h-2.5 w-full rounded-full bg-muted", className)} role="img" aria-label={`${label ? `${label}: ` : ""}${score == null ? "no data" : `${round(score, 0)} out of 100`}${previous != null ? `, previously ${round(previous, 0)}` : ""}`}>
      {score != null && <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(2, score)}%`, background: sevColor(category) }} />}
      {LEVEL_BANDS.slice(1).map((b) => <div key={b} aria-hidden className="absolute inset-y-0 w-0.5 bg-card" style={{ left: `${b}%` }} />)}
      {previous != null && <div aria-hidden className="absolute -inset-y-1 w-0.5 rounded bg-foreground/70" style={{ left: `calc(${previous}% - 1px)` }} title={`Previous ${round(previous, 0)}`} />}
    </div>
  );
}

export function DomainTiles({ domains }: { domains: DomainScore[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {domains.map((d) => (
        <div key={d.key} className="rounded-xl border bg-card p-3.5 shadow-card">
          <div className="text-xs font-medium text-muted-foreground">{d.label}</div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tabular">{d.score == null ? "—" : round(d.score, 0)}</span>
            <CategoryChip category={d.category} empty="No data" />
          </div>
          <ScoreBar className="mt-2.5 h-1.5" score={d.score} category={d.category} label={d.label} />
          <div className="mt-1.5 text-[11px] text-muted-foreground">{d.dimensions ? `${d.dimensions} dimension${d.dimensions === 1 ? "" : "s"} with data` : "no data yet"}</div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Related validated answers (for comparison only)
// ---------------------------------------------------------------------------

type Related = { instrument: "csbd19" | "bps"; factor?: string; item?: string; label: string };
const RELATED: Partial<Record<DimensionKey, Related[]>> = {
  sexual_preoccupation: [{ instrument: "csbd19", factor: "salience", label: "CSBD-19 salience" }],
  consumption_intensity: [{ instrument: "bps", item: "bps1", label: "BPS: using more than you want to" }],
  compulsive_pattern: [{ instrument: "csbd19", factor: "dissatisfaction", label: "CSBD-19 dissatisfaction" }, { instrument: "bps", item: "bps5", label: "BPS: continuing despite guilt" }],
  loss_of_control: [{ instrument: "csbd19", factor: "control", label: "CSBD-19 control" }, { instrument: "bps", item: "bps3", label: "BPS: difficulty resisting strong urges" }],
  control_attempts: [{ instrument: "csbd19", factor: "relapse", label: "CSBD-19 relapse" }, { instrument: "bps", item: "bps2", label: "BPS: unsuccessful attempts to cut back" }],
  psychological_reliance: [{ instrument: "bps", item: "bps4", label: "BPS: using to cope with strong emotions" }],
  functional_impairment: [{ instrument: "csbd19", factor: "negative_consequences", label: "CSBD-19 negative consequences" }],
};

export function relatedAnswers(key: DimensionKey, screenings: Screening[]): { label: string; value: string; date: string }[] {
  const out: { label: string; value: string; date: string }[] = [];
  for (const r of RELATED[key] ?? []) {
    const s = screenings.find((x) => x.kind === "validated" && x.instrument === r.instrument);
    if (!s) continue;
    if (r.factor) {
      const sum = s.subscales?.[r.factor];
      const n = CSBD19.items.filter((i) => i.factor === r.factor).length;
      if (sum != null) out.push({ label: r.label, value: `${sum} of ${n * 4} (minimum ${n})`, date: s.completed_on });
    } else if (r.item) {
      const v = s.answers?.[r.item];
      const opt = INSTRUMENTS[r.instrument].scale.find((o) => o.value === v);
      if (opt) out.push({ label: r.label, value: opt.label, date: s.completed_on });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------

export function DimensionRow({ d, previous, related, defaultOpen }: { d: DimensionDetail; previous?: number | null; related?: { label: string; value: string; date: string }[]; defaultOpen?: boolean }) {
  const missing = Array.isArray(d.missing) ? d.missing : d.missing ? [d.missing] : [];
  const category = d.category === undefined ? categoryForScore(d.score) : d.category;
  const neutral = NEUTRAL_DIMENSIONS.includes(d.key);
  const delta = previous != null && d.score != null ? round(d.score - previous, 0) : null;
  return (
    <details className="group rounded-xl border bg-card shadow-card open:ring-1 open:ring-primary/20" open={defaultOpen}>
      <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto] [&::-webkit-details-marker]:hidden">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{d.label}</div>
          <ConfidencePill level={d.confidence?.level ?? (d.score == null ? "none" : null)} score={d.confidence?.score} className="mt-0.5" />
        </div>
        <div className="order-3 col-span-2 flex items-center gap-3 sm:order-none sm:col-span-1">
          <ScoreBar score={d.score} category={category} previous={previous} label={d.label} />
          <span className="w-9 shrink-0 text-right text-sm font-semibold tabular">{d.score == null ? "—" : round(d.score, 0)}</span>
        </div>
        <div className="flex items-center gap-2">
          <CategoryChip category={category} />
          <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
        </div>
      </summary>

      <div className="space-y-4 border-t px-4 py-4 text-sm">
        {d.description && <p className="text-muted-foreground">{d.description}{neutral && " Attachment is described as higher or lower, never as better or worse."}</p>}
        {d.explanation && <p className="leading-relaxed">{d.explanation}{delta != null && Math.abs(delta) >= 1 && <span className="text-muted-foreground"> {delta > 0 ? "+" : ""}{delta} since the previous saved estimate.</span>}</p>}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[30rem] text-xs">
            <thead className="text-muted-foreground">
              <tr className="text-left">
                <th className="pb-1.5 font-medium">Measure</th>
                <th className="pb-1.5 font-medium">From your records</th>
                <th className="w-28 pb-1.5 font-medium">0–100</th>
                <th className="pb-1.5" />
              </tr>
            </thead>
            <tbody>
              {d.inputs.map((i) => (
                <tr key={i.label} className="border-t align-top">
                  <td className="py-1.5 pr-3">{i.label}</td>
                  <td className={cn("py-1.5 pr-3", i.value == null && "text-muted-foreground italic")}>{i.detail ?? i.note ?? (i.value == null ? "no data" : "")}</td>
                  <td className="py-1.5 pr-3">
                    {i.value == null ? <span className="text-muted-foreground">—</span> : (
                      <span className="flex items-center gap-2"><ScoreBar className="h-1.5" score={i.value} category={null} /><span className="tabular">{round(i.value, 0)}</span></span>
                    )}
                  </td>
                  <td className="py-1.5 text-right">{i.href && <Link href={i.href} className="inline-flex items-center gap-0.5 text-primary hover:underline">Open<ArrowUpRight className="size-3" aria-hidden /></Link>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1.5 text-[11px] text-muted-foreground">Score = average of the measures that have data · weight ×{d.weight} in the overall estimate{d.confidence ? ` · confidence ${d.confidence.score}% (share of measures with enough observations)` : ""}.</p>
        </div>

        {missing.length > 0 && (
          <div>
            <h4 className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Missing information</h4>
            <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">{missing.map((m) => <li key={m}>{m}</li>)}</ul>
          </div>
        )}

        {related && related.length > 0 && (
          <div className="rounded-lg bg-muted/50 px-3 py-2">
            <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Related validated answers — for comparison only</h4>
            <ul className="mt-1 space-y-0.5">
              {related.map((r) => <li key={r.label} className="flex flex-wrap justify-between gap-2"><span>{r.label}</span><span className="text-muted-foreground">{r.value} · {formatDate(r.date, "d MMM yyyy")}</span></li>)}
            </ul>
            <p className="mt-1 text-[11px] text-muted-foreground">Screening answers are never part of this monitoring score.</p>
          </div>
        )}
      </div>
    </details>
  );
}

export function TierBadge({ n }: { n: 1 | 2 | 3 }) {
  return <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{n}</span>;
}

export function PositiveChip({ positive }: { positive: boolean | null }) {
  if (positive == null) return <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">No classification</span>;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium", positive ? "border-[color:var(--sev-4)]/50" : "")}>
      <span aria-hidden className="size-2.5 rounded-full" style={{ background: positive ? "var(--sev-4)" : "var(--sev-1)" }} />
      {positive ? "At or above cut-off" : "Below cut-off"}
    </span>
  );
}
