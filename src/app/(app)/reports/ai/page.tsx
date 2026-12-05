import type { Metadata } from "next";
import { getAiAnalyses, getAllData, getContext } from "@/lib/data";
import { addDays, formatTimestamp } from "@/lib/dates";
import { buildAiSummary } from "@/lib/ai-summary";
import { LinkButton, Notice, PageHeader, Section } from "@/components/page";
import { AiForm } from "./ai-client";

export const metadata: Metadata = { title: "AI analysis" };

export default async function AiPage() {
  const { settings, today, tz } = await getContext();
  const configured = Boolean(process.env.ANTHROPIC_API_KEY);
  const [history, data] = await Promise.all([getAiAnalyses(), settings.aiConsent ? getAllData() : Promise.resolve(null)]);
  const preview = data ? buildAiSummary(data, addDays(today, -89), today, tz) : null;

  return (
    <div className="space-y-6">
      <PageHeader title="AI analysis" description="Optional. Ask questions about your recorded data and get neutral, data-referenced observations." actions={<LinkButton href="/reports" variant="outline">Back to reports</LinkButton>} />
      <Notice>
        Only aggregated statistics are sent (weekly totals, averages, counts and assessment scores) — never your notes or any free text — and only after you turn this on in Settings.
        The analysis is processed by Anthropic&apos;s Claude API. Observations describe your records; they are not diagnoses and correlations are not causes.
      </Notice>

      {!settings.aiConsent ? (
        <Section title="AI analysis is off">
          <p className="mb-3 text-sm text-muted-foreground">Nothing has been sent. You can turn it on, and off again, in Settings → Privacy.</p>
          <LinkButton href="/settings#privacy">Open privacy settings</LinkButton>
        </Section>
      ) : !configured ? (
        <Section title="Not configured">
          <p className="text-sm text-muted-foreground">The server has no ANTHROPIC_API_KEY set, so analysis is unavailable. Add it as an environment variable on the host to enable this feature.</p>
        </Section>
      ) : (
        <Section title="Ask a question"><AiForm /></Section>
      )}

      {preview && (
        <Section title="Exactly what is sent" description="Example for the last 90 days. Open to inspect.">
          <details>
            <summary className="cursor-pointer text-sm text-muted-foreground">Show data summary</summary>
            <pre className="mt-2 max-h-96 overflow-auto rounded-lg bg-muted p-3 text-xs">{JSON.stringify(preview, null, 2)}</pre>
          </details>
        </Section>
      )}

      {history.length > 0 && (
        <Section title="Previous analyses">
          <div className="space-y-2">
            {history.map((h) => (
              <details key={h.id} className="rounded-lg border">
                <summary className="cursor-pointer px-3 py-2.5 text-sm"><span className="font-medium">{h.question}</span> <span className="text-muted-foreground">· {h.period} · {formatTimestamp(h.created_at, tz)}</span></summary>
                <div className="whitespace-pre-wrap border-t px-3 py-3 text-sm leading-relaxed">{h.response}</div>
              </details>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}
