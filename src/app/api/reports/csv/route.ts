import { type NextRequest } from "next/server";
import { getContext } from "@/lib/data";
import { loadReport, parseReportQuery } from "@/lib/report-loader";
import { REPORT_DISCLAIMER, reportRows } from "@/lib/report-format";
import { csvResponse, toCsv } from "@/lib/csv";

export async function GET(req: NextRequest) {
  const { today } = await getContext(); // redirects to /login if signed out
  const q = parseReportQuery(Object.fromEntries(req.nextUrl.searchParams), today);
  const { report } = await loadReport(q);
  const rows = reportRows(report);
  const csv = toCsv([["Section", "Measure", "This period", "Previous period"], ...rows.map((r) => [r.section, r.measure, r.value, r.previous ?? ""]), [], ["Note", REPORT_DISCLAIMER]]);
  return csvResponse(csv, `steady-report-${q.start}-to-${q.end}.csv`);
}
