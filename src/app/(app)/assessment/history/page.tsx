"use client";

import { ClientPage } from "@/components/client-page";
import { getSeverity } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { categoryOf, CATEGORY_NAME, savedDimensions } from "@/lib/analytics/severity";
import { round } from "@/lib/analytics/stats";
import { EmptyState, PageHeader, Section } from "@/components/page";
import { CategoryChip, ConfidencePill, DimensionRow } from "@/components/assessment/severity-ui";
import { DeleteButton } from "@/components/delete-button";
import { deleteRecord } from "@/app/actions/records";
import { AssessmentTabs } from "../tabs";
import { HistoryComparison, RunAssessmentButton } from "../client";
import { ReportView } from "../report-view";

async function load() {
  const history = await getSeverity();
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Assess" title="Assessment history"
        description="Every saved monitoring estimate is kept with its report, its per-dimension explanations and the formula version it was calculated with — including when scores improve."
        actions={<RunAssessmentButton />} />
      <AssessmentTabs />

      <Section title="Compare over time" description="Choose a period and up to three dimensions. One shared 0–100 scale.">
        <HistoryComparison history={history} />
      </Section>

      <Section title="Saved estimates" description={history.length ? `${history.length} saved. Open one to see it exactly as it was generated.` : undefined}>
        {!history.length ? (
          <EmptyState title="No saved estimates yet" description="Save one from the overview when you have a couple of weeks of records. Weekly or fortnightly works well." />
        ) : (
          <div className="space-y-2">
            {history.map((h) => {
              const dims = savedDimensions(h);
              const cat = categoryOf(h);
              return (
                <details key={h.id} className="group rounded-xl border bg-card">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-5 gap-y-1.5 px-4 py-3 text-sm [&::-webkit-details-marker]:hidden">
                    <span className="w-28 font-medium">{formatDate(h.assessment_date, "d MMM yyyy")}</span>
                    <CategoryChip category={cat} empty="No estimate" />
                    <span className="tabular text-muted-foreground">overall {h.overall_score == null ? "—" : round(Number(h.overall_score), 0)}</span>
                    {h.confidence && <ConfidencePill level={h.confidence} score={h.confidence_score} />}
                    <span className="ml-auto text-xs text-muted-foreground">{h.formula_version}</span>
                  </summary>
                  <div className="space-y-5 border-t px-4 py-4">
                    <p className="text-sm text-muted-foreground">
                      {cat ? CATEGORY_NAME[cat] : "No category"} · window {formatDate(h.window_start, "d MMM")} – {formatDate(h.window_end, "d MMM yyyy")}. {h.level_change_reason}
                    </p>
                    {Object.keys(h.report_json ?? {}).length > 0 && <ReportView report={h.report_json} />}
                    {dims.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Dimensions as saved</h3>
                        {dims.map((d) => <DimensionRow key={d.key} d={d} />)}
                      </div>
                    )}
                    <DeleteButton action={deleteRecord.bind(null, "severity", h.id)} what="this saved estimate (only if it was saved by mistake — history is otherwise kept)" />
                  </div>
                </details>
              );
            })}
          </div>
        )}
      </Section>
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title="Assessment history" />;
}
