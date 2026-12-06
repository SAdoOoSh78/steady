// Steady AI analysis (Supabase Edge Function).
// Holds the Anthropic API key so it never reaches the browser. The browser sends only the
// aggregated statistics it built (never notes or free text). This function checks the
// caller's session and their consent, streams Claude's answer back, and stores it under RLS.
//
// Secrets: ANTHROPIC_API_KEY (required). Optional: STEADY_ALLOWED_ORIGINS, comma-separated.

import { createClient } from "npm:@supabase/supabase-js@2";

const MODEL = "claude-opus-5-5";
const MAX_TOKENS = 8000;
// Edge Functions stop after 150 s on the free plan; finish (and save) well before that.
const TIME_BUDGET_MS = 135_000;
const RANGES = ["30d", "90d", "6m", "12m", "all"];

const SYSTEM = `You analyse a person's private self-monitoring data about their consumption of femdom pornography, urges, emotional and identity attachment, psychological reliance, their daily routine and everyday functioning. The person uses this to understand their behaviour and regain control on their own terms.

The data includes "goal_mode", the goal the person chose (for example controlled consumption, gradual reduction, a temporary break or abstinence). Respect it: do not push abstinence when they chose controlled use, and do not encourage consumption when they chose a break or abstinence. It may also include planner figures (planned vs actual time, schedule adherence, time displaced by consumption) and the latest saved "estimated assessment", which is a self-monitoring estimate and not a diagnosis. It may include "validated_screening" results (BPS: 0-10, cut-off 4; CSBD-19: 19-76, cut-off 50; PPCS-18: 18-126, cut-off 76). Describe these as screening results ("at or above / below the published cut-off"), never as a diagnosis, and keep them separate from the personal estimate; if the two disagree, say so plainly and mention that screens can miss problems or flag people without one.

You receive only aggregated statistics as JSON. Rules:
- Refer only to the numbers provided. Quote the specific figures behind each observation.
- Distinguish correlation from causation explicitly. Never claim one thing caused another.
- Point out missing or thin data (e.g. few check-ins, few sessions of a type) and how it limits conclusions.
- Do not diagnose or imply any medical or psychiatric condition. Monitoring levels are personal descriptions, not clinical stages.
- Never describe the person as permanently damaged, broken or incapable of change.
- Never use degrading or deterministic identity labels, and do not treat an increase in consumption or attachment as a permanent change to who they are.
- Never encourage longer sessions, more consumption or greater dependency, and never present greater dependency or attachment as progress.
- A reduction in consumption hours alone is not overall improvement; look at control, preoccupation, functioning and sleep as well.
- Treat unrecorded days and missing check-ins as missing information, never as zero consumption or zero symptoms.
- If asked whether they have an addiction or disorder, explain that only a qualified clinician can assess that (for example against ICD-11 compulsive sexual behaviour disorder criteria) and describe what the records show instead.
- Be direct, objective and non-judgmental. Use plain language and short sections with headings. No explicit sexual content.
- Finish with 2-4 neutral, practical suggestions for what to track or try next, consistent with the person's own goals.`;

const DEFAULT_ORIGINS = ["https://sadooosh78.github.io", "http://localhost:3000"];

function corsHeaders(req: Request): Record<string, string> {
  const allowed = (Deno.env.get("STEADY_ALLOWED_ORIGINS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const list = allowed.length ? allowed : DEFAULT_ORIGINS;
  const origin = req.headers.get("Origin") ?? "";
  return {
    "Access-Control-Allow-Origin": list.includes(origin) ? origin : list[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

function json(req: Request, status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders(req), "Content-Type": "application/json" } });
}

function cleanText(s: string) {
  // Strip control characters except newlines and tabs.
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, 405, { error: "Method not allowed" });

  // 1. Who is calling? Every database call below runs as this user, so RLS applies.
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) return json(req, 401, { error: "Please sign in again." });
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData.user) return json(req, 401, { error: "Please sign in again." });

  // 2. Validate input.
  let body: { question?: unknown; range?: unknown; summary?: unknown };
  try {
    const raw = await req.text();
    if (raw.length > 300_000) return json(req, 413, { error: "The data summary is too large." });
    body = JSON.parse(raw);
  } catch {
    return json(req, 400, { error: "Invalid request." });
  }
  const question = typeof body.question === "string" ? cleanText(body.question) : "";
  const range = typeof body.range === "string" ? body.range : "";
  if (question.length < 3 || question.length > 1000) return json(req, 400, { error: "The question must be 3 to 1000 characters." });
  if (!RANGES.includes(range)) return json(req, 400, { error: "Unknown period." });
  if (!body.summary || typeof body.summary !== "object") return json(req, 400, { error: "Missing data summary." });

  // 3. Consent is checked here too, not only in the browser.
  const { data: profile, error: profileError } = await supabase.from("st_profiles").select("settings_json").eq("id", userData.user.id).maybeSingle();
  if (profileError) return json(req, 500, { error: "Could not read your settings." });
  if (!profile?.settings_json?.aiConsent) return json(req, 403, { error: "AI analysis is off. Turn it on in Settings first." });

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return json(req, 503, { error: "AI analysis is not configured (ANTHROPIC_API_KEY secret is missing in Supabase)." });

  // 4. Ask Claude, streaming. The reply to the browser is newline-delimited JSON events.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort("time"), TIME_BUDGET_MS);
  let upstream: Response;
  try {
    upstream = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-beta": "server-side-fallback-2026-07-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        stream: true,
        fallbacks: "default",
        output_config: { effort: "medium" },
        system: SYSTEM,
        messages: [{ role: "user", content: `Question: ${question}\n\nAggregated data (JSON):\n${JSON.stringify(body.summary)}` }],
      }),
    });
  } catch {
    clearTimeout(timer);
    return json(req, 502, { error: "Could not reach the analysis service." });
  }
  if (!upstream.ok || !upstream.body) {
    clearTimeout(timer);
    const status = upstream.status;
    const message = status === 429 || status === 529 ? "The analysis service is busy. Please try again shortly."
      : status === 401 ? "The analysis service key is invalid."
      : `Analysis service error (${status}).`;
    return json(req, 502, { error: message });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(out) {
      const send = (e: unknown) => out.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      let text = "";
      let model = MODEL;
      let stopReason: string | null = null;
      let cutShort = false;
      try {
        const reader = upstream.body!.pipeThrough(new TextDecoderStream()).getReader();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += value;
          let i;
          while ((i = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, i).trim();
            buf = buf.slice(i + 1);
            if (!line.startsWith("data:")) continue;
            const ev = JSON.parse(line.slice(5));
            if (ev.type === "message_start" && ev.message?.model) model = ev.message.model;
            else if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") {
              text += ev.delta.text;
              send({ t: "delta", text: ev.delta.text });
            } else if (ev.type === "message_delta" && ev.delta?.stop_reason) stopReason = ev.delta.stop_reason;
            else if (ev.type === "error") throw new Error(ev.error?.message ?? "Analysis service error.");
          }
        }
      } catch (e) {
        if (controller.signal.aborted) cutShort = true;
        else {
          send({ t: "error", message: e instanceof Error ? e.message : "Analysis failed." });
          out.close();
          clearTimeout(timer);
          return;
        }
      }
      clearTimeout(timer);

      if (stopReason === "refusal") {
        send({ t: "error", message: "The analysis service declined this request. Try rephrasing the question." });
        return out.close();
      }
      text = text.trim();
      if (!text) {
        send({ t: "error", message: cutShort ? "The analysis took too long. Try a shorter period." : "The analysis returned no text." });
        return out.close();
      }
      if (cutShort) {
        const note = "\n\n[Stopped early because the analysis took too long. Try a shorter period for a complete answer.]";
        text += note;
        send({ t: "delta", text: note });
      }
      const { error } = await supabase.from("st_ai_analyses").insert({ question, period: range, response: text, model });
      if (error) send({ t: "error", message: `The answer could not be saved: ${error.message}` });
      else send({ t: "done" });
      out.close();
    },
  });

  return new Response(stream, {
    headers: { ...corsHeaders(req), "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
});
