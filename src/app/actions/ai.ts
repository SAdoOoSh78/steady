// Optional AI analysis. Runs only when the user has given explicit consent in Settings.
// The browser builds the aggregated statistics (never notes or free text) and sends them to
// the `steady-ai` Supabase Edge Function, which holds the API key, re-checks consent,
// streams the answer back and stores it.

import { z } from "zod";
import { refreshData } from "@/lib/refresh";
import { getAllData, getContext } from "@/lib/data";
import { parseRange, rangeBounds } from "@/lib/dates";
import { buildAiSummary } from "@/lib/ai-summary";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { cleanText } from "@/lib/validation";

const inputSchema = z.object({
  question: z.string().min(3).max(1000),
  range: z.enum(["30d", "90d", "6m", "12m", "all"]),
});

export async function runAiAnalysis(
  input: z.infer<typeof inputSchema>,
  onText?: (soFar: string) => void,
): Promise<ActionResult<{ response: string }>> {
  try {
    const v = inputSchema.parse(input);
    const question = cleanText(v.question) ?? "";
    const { supabase, settings, today, tz } = await getContext();
    if (!settings.aiConsent) throw new Error("AI analysis is off. Turn it on in Settings first.");

    const data = await getAllData();
    const earliest = [...data.sessions.map((s) => s.session_date), ...data.checkins.map((c) => c.checkin_date)].sort()[0] ?? null;
    const { start, end } = rangeBounds(parseRange(v.range), today, earliest);
    const summary = buildAiSummary(data, start, end, tz);

    const { data: auth } = await supabase.auth.getSession();
    const token = auth.session?.access_token;
    if (!token) throw new Error("Please sign in again.");

    const res = await fetch(`${SUPABASE_URL}/functions/v1/steady-ai`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ question, range: v.range, summary }),
    });
    if (!res.ok || !res.body) {
      const err = await res.json().catch(() => null);
      throw new Error(err?.error ?? (res.status === 404 ? "The AI analysis function is not deployed." : `Analysis failed (${res.status}).`));
    }

    // Newline-delimited JSON events: {t:"delta",text} … then {t:"done"} or {t:"error",message}.
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let text = "";
    let buf = "";
    let finished = false;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += value;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line) continue;
        const ev = JSON.parse(line) as { t: string; text?: string; message?: string };
        if (ev.t === "delta" && ev.text) {
          text += ev.text;
          onText?.(text);
        } else if (ev.t === "error") throw new Error(ev.message ?? "Analysis failed.");
        else if (ev.t === "done") finished = true;
      }
    }
    if (!finished) throw new Error("The connection to the analysis service was interrupted.");
    refreshData();
    return ok({ response: text.trim() });
  } catch (e) {
    return fail(e);
  }
}
