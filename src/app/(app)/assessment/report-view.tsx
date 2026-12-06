import { AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, ListChecks, Scale, ShieldCheck, SearchX } from "lucide-react";
import { round } from "@/lib/analytics/stats";
import { cn } from "@/lib/utils";
import type { AssessmentReport } from "@/lib/types";

const DIR = {
  improving: { text: "improving", cls: "text-[color:var(--status-good)]", Icon: ArrowDownRight },
  worsening: { text: "worsening", cls: "text-[color:var(--status-critical)]", Icon: ArrowUpRight },
  stable: { text: "stable", cls: "text-muted-foreground", Icon: ArrowRight },
  higher: { text: "higher", cls: "text-muted-foreground", Icon: ArrowUpRight },
  lower: { text: "lower", cls: "text-muted-foreground", Icon: ArrowDownRight },
  unknown: { text: "no comparison", cls: "text-muted-foreground", Icon: ArrowRight },
} as const;

function Block({ icon: Icon, title, children, tone }: { icon: typeof ListChecks; title: string; children: React.ReactNode; tone?: "warn" | "good" }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Icon className={cn("size-4", tone === "warn" ? "text-[color:var(--status-serious)]" : tone === "good" ? "text-[color:var(--status-good)]" : "text-muted-foreground")} aria-hidden />
        {title}
      </h3>
      <div className="text-sm">{children}</div>
    </div>
  );
}

export function ReportView({ report }: { report: Partial<AssessmentReport> }) {
  const changes = report.changes?.filter((c) => c.direction !== "unknown") ?? [];
  return (
    <div className="space-y-4">
      {report.summary && <p className="text-[0.95rem] leading-relaxed text-pretty">{report.summary}</p>}
      {report.profile?.statement && <p className="rounded-lg border-l-2 border-primary bg-primary/5 px-3 py-2 text-sm">{report.profile.statement}</p>}
      {report.overallTrend && <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm">{report.overallTrend}</p>}

      <div className="grid gap-3 lg:grid-cols-2">
        <Block icon={AlertTriangle} title="Main warning indicators" tone="warn">
          {report.warnings?.length ? (
            <ul className="space-y-2">{report.warnings.map((w, i) => <li key={i}><div>{w.text}</div>{w.evidence && <div className="text-xs text-muted-foreground">Based on: {w.evidence}</div>}</li>)}</ul>
          ) : <p className="text-muted-foreground">No dimension is in the high range.</p>}
        </Block>
        <Block icon={ShieldCheck} title="Protective factors" tone="good">
          {report.protective?.length ? (
            <ul className="space-y-2">{report.protective.map((p, i) => <li key={i}><div>{p.text}</div>{p.evidence && <div className="text-xs text-muted-foreground">{p.evidence}</div>}</li>)}</ul>
          ) : <p className="text-muted-foreground">None identified from the recorded data yet.</p>}
        </Block>
      </div>

      {report.screening && report.screening.length > 0 && (
        <Block icon={Scale} title="Compared with validated screening">
          <ul className="space-y-1.5">{report.screening.map((t, i) => <li key={i}>{t}</li>)}</ul>
          <p className="mt-2 text-xs text-muted-foreground">Screening scores are compared with the estimate but never used to calculate it.</p>
        </Block>
      )}

      {changes.length > 0 && (
        <Block icon={ArrowRight} title="Changes since the previous saved estimate">
          <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {changes.map((c) => {
              const d = DIR[c.direction];
              return (
                <li key={c.dimension} className="flex justify-between gap-3">
                  <span>{c.label}</span>
                  <span className={cn("inline-flex items-center gap-1 tabular", d.cls)}>
                    {round(c.previous, 0)} → {round(c.current, 0)} <d.Icon className="size-3.5" aria-hidden /> {d.text}
                  </span>
                </li>
              );
            })}
          </ul>
        </Block>
      )}

      <div className="grid gap-3 lg:grid-cols-3">
        <Block icon={ListChecks} title="Evidence from your records">
          <ul className="list-disc space-y-1 pl-4 text-muted-foreground">{report.evidence?.map((e, i) => <li key={i}>{e}</li>)}</ul>
        </Block>
        <Block icon={SearchX} title="Missing information">
          {report.missing?.length ? <ul className="list-disc space-y-1 pl-4 text-muted-foreground">{report.missing.map((e, i) => <li key={i}>{e}</li>)}</ul> : <p className="text-muted-foreground">Nothing important is missing.</p>}
        </Block>
        <Block icon={ArrowRight} title="Suggested next steps">
          <ul className="list-disc space-y-1 pl-4">{report.nextSteps?.map((e, i) => <li key={i}>{e}</li>)}</ul>
        </Block>
      </div>
    </div>
  );
}
