"use server";

// Optional AI analysis. Runs only when the user has given explicit consent in Settings,
// sends only aggregated statistics (never notes or free text), and stores the answer.

import Anthropic from "@anthropic-ai/sdk";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAllData, getContext } from "@/lib/data";
import { parseRange, rangeBounds } from "@/lib/dates";
import { buildAiSummary } from "@/lib/ai-summary";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { cleanText } from "@/lib/validation";

const MODEL = "claude-opus-5-5";

const SYSTEM = `You analyse a person's private self-monitoring data about their consumption of femdom pornography, urges, emotional and identity attachment, psychological reliance and everyday functioning. The person uses this to understand their behaviour and regain control on their own terms; their current goal is controlled consumption, not necessarily abstinence.

You receive only aggregated statistics as JSON. Rules:
- Refer only to the numbers provided. Quote the specific figures behind each observation.
- Distinguish correlation from causation explicitly. Never claim one thing caused another.
- Point out missing or thin data (e.g. few check-ins, few sessions of a type) and how it limits conclusions.
- Do not diagnose or imply any medical or psychiatric condition. Monitoring levels are personal descriptions, not clinical stages.
- Never describe the person as permanently damaged, broken or incapable of change.
- Never use degrading or deterministic identity labels, and do not treat an increase in consumption or attachment as a permanent change to who they are.
- Never encourage longer sessions, more consumption or greater dependency.
- Be direct, objective and non-judgmental. Use plain language and short sections with headings. No explicit sexual content.
- Finish with 2-4 neutral, practical suggestions for what to track or try next, consistent with the person's own goals.`;

const inputSchema = z.object({
  question: z.string().min(3).max(1000),
  range: z.enum(["30d", "90d", "6m", "12m", "all"]),
});

export async function runAiAnalysis(input: z.infer<typeof inputSchema>): Promise<ActionResult<{ response: string }>> {
  try {
    const v = inputSchema.parse(input);
    const question = cleanText(v.question) ?? "";
    const { supabase, settings, today, tz } = await getContext();
    if (!settings.aiConsent) throw new Error("AI analysis is off. Turn it on in Settings first.");
    if (!process.env.ANTHROPIC_API_KEY) throw new Error("AI analysis is not configured on this server (ANTHROPIC_API_KEY is missing).");

    const data = await getAllData();
    const earliest = [...data.sessions.map((s) => s.session_date), ...data.checkins.map((c) => c.checkin_date)].sort()[0] ?? null;
    const { start, end } = rangeBounds(parseRange(v.range), today, earliest);
    const summary = buildAiSummary(data, start, end, tz);

    const client = new Anthropic();
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "high" },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: `Question: ${question}\n\nAggregated data (JSON):\n${JSON.stringify(summary)}`,
        },
      ],
    });

    if (response.stop_reason === "refusal") throw new Error("The analysis service declined this request. Try rephrasing the question.");
    const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
    if (!text) throw new Error("The analysis returned no text.");

    const { error } = await supabase.from("st_ai_analyses").insert({ question, period: v.range, response: text, model: response.model });
    if (error) throw new Error(error.message);
    revalidatePath("/reports/ai");
    return ok({ response: text });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return { ok: false, error: "The analysis service is busy. Please try again shortly." };
    if (e instanceof Anthropic.AuthenticationError) return { ok: false, error: "The analysis service key is invalid." };
    if (e instanceof Anthropic.APIError) return { ok: false, error: `Analysis service error (${e.status ?? "network"}).` };
    return fail(e);
  }
}
