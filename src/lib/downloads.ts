// File exports, generated in the browser (formerly /api/export and /api/reports/*).
// Nothing is uploaded: the file is built from the user's own data and saved locally.

import { getAiAnalyses, getAllData, getContext } from "./data";
import { toCsv } from "./csv";
import { formatDate, utcToLocalDateTime } from "./dates";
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

export type ExportFormat = "json" | "sessions-csv" | "checkins-csv" | "activities-csv" | "urges-csv";

/** Full data export of everything stored for the signed-in user. */
export async function downloadExport(format: ExportFormat) {
  const { profile, today } = await getContext();
  const [data, ai] = await Promise.all([getAllData(), getAiAnalyses()]);

  if (format === "sessions-csv") {
    const cols = ["session_date", "start_time", "end_time", "duration_minutes", "session_type", "masturbation", "orgasm", "orgasm_count", "urge_before", "arousal_before", "intended_duration", "max_duration", "difficulty_stopping", "lost_track_of_time", "motivations", "planned", "stop_attempts", "postponed_stopping", "cancelled_plans", "sacrificed_sleep", "postponed_study_work", "broke_commitment", "limit_reflection", "notes"] as const;
    const outcomeCols = ["satisfaction", "sexual_fulfilment", "emotional_comfort", "emptiness", "loneliness", "guilt", "desire_to_return", "desire_to_continue", "relaxation", "sexual_incompleteness", "missing_fantasy_world", "want_more_stimulation"] as const;
    const rows = data.sessions.map((s) => [...cols.map((c) => s[c]), ...outcomeCols.map((c) => s.outcome?.[c] ?? "")]);
    return save(toCsv([[...cols, ...outcomeCols], ...rows]), "text/csv;charset=utf-8", `steady-sessions-${today}.csv`);
  }
  if (format === "checkins-csv") {
    const keys = data.checkins.length ? Object.keys(data.checkins[0]).filter((k) => !["id", "user_id"].includes(k)) : ["checkin_date"];
    const rows = data.checkins.map((c) => keys.map((k) => (c as unknown as Record<string, unknown>)[k]));
    return save(toCsv([keys, ...rows]), "text/csv;charset=utf-8", `steady-checkins-${today}.csv`);
  }
  if (format === "activities-csv") {
    const cats = new Map(data.categories.map((c) => [c.id, c.name]));
    const cols = ["start_local", "end_local", "title", "category", "kind", "planned_duration", "actual_duration", "status", "deviation_reason", "priority", "unplanned", "recurring", "related_session_id", "notes"];
    const rows = data.activities.filter((a) => !a.hidden).map((a) => [
      utcToLocalDateTime(a.start_datetime, profile.timezone), utcToLocalDateTime(a.end_datetime, profile.timezone), a.title, a.category_id ? cats.get(a.category_id) ?? "" : "",
      a.kind, a.planned_duration, a.actual_duration ?? "", a.status, a.deviation_reason ?? "", a.priority, a.unplanned, !!a.recurrence_rule_id, a.related_session_id ?? "", a.notes ?? "",
    ]);
    return save(toCsv([cols, ...rows]), "text/csv;charset=utf-8", `steady-schedule-${today}.csv`);
  }
  if (format === "urges-csv") {
    const cols = ["occurred_local", "intensity", "duration_minutes", "triggers", "trigger_other", "emotional_state", "resulted_in_consumption", "resisted", "redirected_attention", "notes"];
    const rows = data.urges.map((u) => [utcToLocalDateTime(u.occurred_at, profile.timezone), u.intensity, u.duration_minutes ?? "", u.trigger_categories.join("|"), u.trigger_other ?? "", u.emotional_state ?? "", u.resulted_in_consumption, u.resisted, u.redirected_attention, u.notes ?? ""]);
    return save(toCsv([cols, ...rows]), "text/csv;charset=utf-8", `steady-urges-${today}.csv`);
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
