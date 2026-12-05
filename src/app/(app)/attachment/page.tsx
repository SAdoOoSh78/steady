"use client";

import { ClientPage } from "@/components/client-page";
import { Plus } from "lucide-react";
import { getEmotional } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { EMOTIONAL } from "@/lib/questionnaires";
import { assessmentSeries } from "@/lib/analytics/series";
import { SERIES } from "@/lib/domain";
import { Meter, TimeChart } from "@/components/charts";
import { AssessmentHistory } from "@/components/assessment-history";
import { Change, EmptyState, HowCalculated, LinkButton, NOT_CLINICAL, Notice, PageHeader, Section } from "@/components/page";

async function load() {
  const rows = await getEmotional();
  const [latest, prev] = rows;
  const series = assessmentSeries(rows, {
    overall: (r) => r.emotional_attachment_score, companionship: (r) => r.companionship_score, comfort: (r) => r.comfort_score, separation: (r) => r.separation_score,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Emotional attachment"
        description="How much femdom pornography meets emotional needs (companionship, comfort, the prospect of separation), as distinct from sexual needs."
        actions={<LinkButton href="/attachment/new"><Plus aria-hidden /> New assessment</LinkButton>}
      />
      <Notice>{NOT_CLINICAL} A change in this score is described as a change, not as progress or decline.</Notice>

      {!latest ? (
        <EmptyState title="No assessment yet" description="Take the 15-question assessment to get your first emotional attachment score." action={<LinkButton href="/attachment/new">Start assessment</LinkButton>} />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <Section title="Current score" description={`Assessment of ${formatDate(latest.assessment_date)}`}>
              <div className="text-4xl font-semibold tabular">{Number(latest.emotional_attachment_score).toFixed(1)}<span className="text-lg text-muted-foreground"> / 10</span></div>
              <div className="mt-1"><Change current={Number(latest.emotional_attachment_score)} previous={prev ? Number(prev.emotional_attachment_score) : null} /> <span className="text-xs text-muted-foreground">vs previous</span></div>
              <HowCalculated>
                <p>Average of all 15 answers (0–10). Companionship, emotional comfort and emotional separation are each the average of their 5 questions.</p>
              </HowCalculated>
            </Section>
            <Section title="Dimensions" className="lg:col-span-2">
              <div className="space-y-4">
                <Meter label="Companionship" value={Number(latest.companionship_score)} max={10} />
                <Meter label="Emotional comfort" value={Number(latest.comfort_score)} max={10} />
                <Meter label="Emotional separation" value={Number(latest.separation_score)} max={10} />
              </div>
            </Section>
          </div>
          <TimeChart
            title="Development over time" description="One point per assessment."
            data={series}
            series={[{ key: "overall", label: "Overall", color: SERIES[1] }, { key: "companionship", label: "Companionship", color: SERIES[2] }, { key: "comfort", label: "Comfort", color: SERIES[3] }, { key: "separation", label: "Separation", color: SERIES[4] }]}
            yMax={10} xLabel="Assessment"
          />
        </>
      )}

      <Section title="History" description="Every assessment is kept. Open one to see the individual answers.">
        <AssessmentHistory
          kind="emotional" rows={rows} questionnaire={EMOTIONAL} getAnswers={(r) => r.answers_json}
          columns={[{ label: "Overall", get: (r) => r.emotional_attachment_score }, { label: "Companionship", get: (r) => r.companionship_score }, { label: "Comfort", get: (r) => r.comfort_score }, { label: "Separation", get: (r) => r.separation_score }]}
        />
      </Section>
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Emotional attachment"} />;
}
