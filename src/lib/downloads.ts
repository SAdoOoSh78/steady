// File exports, generated in the browser (formerly /api/export and /api/reports/*).
// Nothing is uploaded: the file is built from the user's own data and saved locally.

import { getAiAnalyses, getAllData, getContext } from "./data";
import { toCsv } from "./csv";
import { formatDate } from "./dates";
import { loadReport, parseReportQuery } from "./report-loader";
import { REPORT_DISCLAIMER, reportRows } from "./report-format";
import { renderReportPdf } from "./pdf";

function save(data: BlobPart, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export type ExportFormat = "json" | "sessions-csv" | "checkins-csv";

/** Full data export of everything stored for the signed-in user. */
export async function downloadExport(format: ExportFormat) {
  const { profile, today } = await getContext();
  const [data, ai] = await Promise.all([getAllData(), getAiAnalyses()]);

  if (format === "sessions-csv") {
    const cols = ["session_date", "start_time", "end_time", "duration_minutes", "session_type", "masturbation", "orgasm", "orgasm_count", "urge_before", "arousal_before", "intended_duration", "difficulty_stopping", "lost_track_of_time", "motivations", "planned", "stop_attempts", "postponed_stopping", "cancelled_plans", "sacrificed_sleep", "postponed_study_work", "broke_commitment", "notes"] as const;
    const outcomeCols = ["satisfaction", "sexual_fulfilment", "emotional_comfort", "emptiness", "loneliness", "guilt", "desire_to_return", "desire_to_continue", "relaxation", "sexual_incompleteness", "missing_fantasy_world", "want_more_stimulation"] as const;
    const rows = data.sessions.map((s) => [...cols.map((c) => s[c]), ...outcomeCols.map((c) => s.outcome?.[c] ?? "")]);
    return save(toCsv([[...cols, ...outcomeCols], ...rows]), "text/csv;charset=utf-8", `steady-sessions-${today}.csv`);
  }
  if (format === "checkins-csv") {
    const keys = data.checkins.length ? Object.keys(data.checkins[0]).filter((k) => !["id", "user_id"].includes(k)) : ["checkin_date"];
    const rows = data.checkins.map((c) => keys.map((k) => (c as unknown as Record<string, unknown>)[k]));
    return save(toCsv([keys, ...rows]), "text/csv;charset=utf-8", `steady-checkins-${today}.csv`);
  }
  const body = JSON.stringify({ exported_at: new Date().toISOString(), profile, ...data, ai_analyses: ai }, null, 2);
  save(body, "application/json;charset=utf-8", `steady-export-${today}.json`);
}

/** Period report as CSV or PDF; `query` is the report page's own parameters. */
export async function downloadReport(kind: "csv" | "pdf", query: Record<string, string>) {
  const { today } = await getContext();
  const q = parseReportQuery(query, today);
  const { report } = await loadReport(q);
  const rows = reportRows(report);
  if (kind === "csv") {
    const csv = toCsv([["Section", "Measure", "This period", "Previous period"], ...rows.map((r) => [r.section, r.measure, r.value, r.previous ?? ""]), [], ["Note", REPORT_DISCLAIMER]]);
    return save(csv, "text/csv;charset=utf-8", `steady-report-${q.start}-to-${q.end}.csv`);
  }
  const bytes = await renderReportPdf({
    title: `Steady report (${q.period})`,
    subtitle: `${formatDate(q.start)} - ${formatDate(q.end)} · columns: measure, this period, previous period · generated ${formatDate(today)}`,
    rows,
    disclaimer: REPORT_DISCLAIMER,
  });
  save(bytes as BlobPart, "application/pdf", `steady-report-${q.start}-to-${q.end}.pdf`);
}
