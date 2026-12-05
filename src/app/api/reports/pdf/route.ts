import { type NextRequest } from "next/server";
import { getContext } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { loadReport, parseReportQuery } from "@/lib/report-loader";
import { REPORT_DISCLAIMER, reportRows } from "@/lib/report-format";
import { renderReportPdf } from "@/lib/pdf";

export async function GET(req: NextRequest) {
  const { today } = await getContext();
  const q = parseReportQuery(Object.fromEntries(req.nextUrl.searchParams), today);
  const { report } = await loadReport(q);
  const bytes = await renderReportPdf({
    title: `Steady report (${q.period})`,
    subtitle: `${formatDate(q.start)} - ${formatDate(q.end)} · columns: measure, this period, previous period · generated ${formatDate(today)}`,
    rows: reportRows(report),
    disclaimer: REPORT_DISCLAIMER,
  });
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="steady-report-${q.start}-to-${q.end}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
