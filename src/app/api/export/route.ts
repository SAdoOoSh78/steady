import { type NextRequest } from "next/server";
import { getAiAnalyses, getAllData, getContext } from "@/lib/data";
import { csvResponse, toCsv } from "@/lib/csv";

// Full data export of everything stored for the signed-in user.
export async function GET(req: NextRequest) {
  const { profile, today } = await getContext();
  const [data, ai] = await Promise.all([getAllData(), getAiAnalyses()]);
  const format = req.nextUrl.searchParams.get("format");

  if (format === "sessions-csv") {
    const cols = ["session_date", "start_time", "end_time", "duration_minutes", "session_type", "masturbation", "orgasm", "orgasm_count", "urge_before", "arousal_before", "intended_duration", "difficulty_stopping", "lost_track_of_time", "motivations", "planned", "stop_attempts", "postponed_stopping", "cancelled_plans", "sacrificed_sleep", "postponed_study_work", "broke_commitment", "notes"] as const;
    const outcomeCols = ["satisfaction", "sexual_fulfilment", "emotional_comfort", "emptiness", "loneliness", "guilt", "desire_to_return", "desire_to_continue", "relaxation", "sexual_incompleteness", "missing_fantasy_world", "want_more_stimulation"] as const;
    const rows = data.sessions.map((s) => [...cols.map((c) => s[c]), ...outcomeCols.map((c) => s.outcome?.[c] ?? "")]);
    return csvResponse(toCsv([[...cols, ...outcomeCols], ...rows]), `steady-sessions-${today}.csv`);
  }
  if (format === "checkins-csv") {
    const keys = data.checkins.length ? Object.keys(data.checkins[0]).filter((k) => !["id", "user_id"].includes(k)) : ["checkin_date"];
    const rows = data.checkins.map((c) => keys.map((k) => (c as unknown as Record<string, unknown>)[k]));
    return csvResponse(toCsv([keys, ...rows]), `steady-checkins-${today}.csv`);
  }

  const body = JSON.stringify({ exported_at: new Date().toISOString(), profile, ...data, ai_analyses: ai }, null, 2);
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="steady-export-${today}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
