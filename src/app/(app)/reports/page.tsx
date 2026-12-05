import type { Metadata } from "next";
import { Download } from "lucide-react";
import { getContext } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { REPORT_PERIODS } from "@/lib/analytics/report";
import { loadReport, parseReportQuery } from "@/lib/report-loader";
import { REPORT_DISCLAIMER, reportRows } from "@/lib/report-format";
import { buttonVariants } from "@/components/ui/button";
import { Notice, PageHeader, Section } from "@/components/page";

export const metadata: Metadata = { title: "Reports" };

const LABEL: Record<(typeof REPORT_PERIODS)[number], string> = { daily: "Daily", weekly: "Weekly", monthly: "Monthly", quarterly: "Quarterly", annual: "Annual", custom: "Custom range" };
const input = "h-9 rounded-lg border border-input bg-transparent px-3 text-sm dark:bg-input/30";

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const { today } = await getContext();
  const q = parseReportQuery(await searchParams, today);
  const { report } = await loadReport(q);
  const rows = reportRows(report);
  const sections = [...new Set(rows.map((r) => r.section))];
  const qs = new URLSearchParams({ period: q.period, date: q.anchor, start: q.start, end: q.end }).toString();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description="Each report states its observation period and how many check-ins were completed, so missing data is not mistaken for improvement."
        actions={
          <>
            <a href="/reports/ai" className={buttonVariants({ variant: "outline" })}>AI analysis</a>
            <a href={`/api/reports/pdf?${qs}`} className={buttonVariants({ variant: "outline" })}><Download aria-hidden /> PDF</a>
            <a href={`/api/reports/csv?${qs}`} className={buttonVariants({ variant: "outline" })}><Download aria-hidden /> CSV</a>
          </>
        }
      />

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
        <label className="space-y-1 text-sm">
          <span className="block font-medium">Report</span>
          <select name="period" defaultValue={q.period} className={input}>
            {REPORT_PERIODS.map((p) => <option key={p} value={p}>{LABEL[p]}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium">Containing date</span>
          <input type="date" name="date" defaultValue={q.anchor} max={today} className={input} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium">Custom start</span>
          <input type="date" name="start" defaultValue={q.period === "custom" ? q.start : ""} max={today} className={input} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium">Custom end</span>
          <input type="date" name="end" defaultValue={q.period === "custom" ? q.end : ""} max={today} className={input} />
        </label>
        <button type="submit" className={buttonVariants()}>Show report</button>
      </form>

      <div className="rounded-xl border bg-card p-4">
        <div className="text-lg font-semibold">{LABEL[q.period]} report: {formatDate(q.start)} – {formatDate(q.end)}</div>
        <div className="text-sm text-muted-foreground">
          {report.current.days} days · {report.current.checkinsCompleted} check-ins completed ({report.current.checkinCoveragePct}%) · {report.current.observedDays} days with any record ·
          compared with {formatDate(report.previous.start)} – {formatDate(report.previous.end)}
        </div>
      </div>
      {report.dataWarnings.map((w) => <Notice key={w} tone="warning">{w}</Notice>)}

      {sections.filter((s) => s !== "Data notes").map((s) => (
        <Section key={s} title={s}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-1.5 pr-3 font-medium">Measure</th>
                  <th className="py-1.5 pr-3 font-medium">This period</th>
                  <th className="py-1.5 font-medium">Previous period</th>
                </tr>
              </thead>
              <tbody>
                {rows.filter((r) => r.section === s).map((r, i) => (
                  <tr key={i} className="border-b last:border-0">
                    <td className="py-1.5 pr-3 text-muted-foreground">{r.measure}</td>
                    <td className="py-1.5 pr-3 tabular">{r.value}</td>
                    <td className="py-1.5 text-muted-foreground tabular">{r.previous ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      ))}
      <p className="text-xs text-muted-foreground">{REPORT_DISCLAIMER}</p>
    </div>
  );
}
