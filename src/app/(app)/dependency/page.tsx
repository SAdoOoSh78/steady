"use client";

import { ClientPage } from "@/components/client-page";
import { Plus } from "lucide-react";
import { getDependency } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { DEPENDENCY } from "@/lib/questionnaires";
import { assessmentSeries } from "@/lib/analytics/series";
import { SERIES } from "@/lib/domain";
import { TimeChart } from "@/components/charts";
import { AssessmentHistory } from "@/components/assessment-history";
import { Change, EmptyState, HowCalculated, LinkButton, NOT_CLINICAL, Notice, PageHeader, Section } from "@/components/page";

async function load() {
  const dependency = await getDependency();
  const [dep, depPrev] = dependency;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Psychological dependency"
        description="Four separate dimensions: preoccupation, emotional reliance, reward comparison and perceived need."
        actions={<LinkButton href="/dependency/new"><Plus aria-hidden /> New assessment</LinkButton>}
      />
      <Notice>{NOT_CLINICAL} The four dimensions are reported separately and are never combined into a diagnosis.</Notice>
      {!dep ? (
        <EmptyState title="No dependency assessment yet" action={<LinkButton href="/dependency/new">Start assessment</LinkButton>} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {([
              ["Preoccupation", dep.preoccupation_score, depPrev?.preoccupation_score],
              ["Emotional reliance", dep.emotional_reliance_score, depPrev?.emotional_reliance_score],
              ["Reward comparison", dep.reward_comparison_score, depPrev?.reward_comparison_score],
              ["Perceived need", dep.perceived_need_score, depPrev?.perceived_need_score],
            ] as const).map(([label, v, p]) => (
              <div key={label} className="rounded-xl border bg-card p-4">
                <div className="text-xs font-medium text-muted-foreground">{label}</div>
                <div className="mt-1 text-2xl font-semibold tabular">{Number(v).toFixed(1)}<span className="text-sm text-muted-foreground"> / 10</span></div>
                <Change current={Number(v)} previous={p == null ? null : Number(p)} goodWhen={label === "Preoccupation" ? "lower" : "neutral"} />
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Latest assessment: {formatDate(dep.assessment_date)}. These four are reported separately and are not combined into one diagnosis. Each is the average of its four questions.</p>
          <TimeChart
            title="Dependency dimensions over time" description="One point per assessment."
            data={assessmentSeries(dependency, { preoccupation: (r) => r.preoccupation_score, reliance: (r) => r.emotional_reliance_score, reward: (r) => r.reward_comparison_score, need: (r) => r.perceived_need_score })}
            series={[{ key: "preoccupation", label: "Preoccupation", color: SERIES[1] }, { key: "reliance", label: "Emotional reliance", color: SERIES[2] }, { key: "reward", label: "Reward comparison", color: SERIES[3] }, { key: "need", label: "Perceived need", color: SERIES[4] }]}
            yMax={10} xLabel="Assessment"
          />
        </>
      )}
      <Section title="Dependency history">
        <AssessmentHistory kind="dependency" rows={dependency} questionnaire={DEPENDENCY} getAnswers={(r) => r.answers_json}
          columns={[{ label: "Preoccupation", get: (r) => r.preoccupation_score }, { label: "Reliance", get: (r) => r.emotional_reliance_score }, { label: "Reward", get: (r) => r.reward_comparison_score }, { label: "Need", get: (r) => r.perceived_need_score }]} />
      </Section>
      {dep && (
        <Section title="Individual questions" description="Latest answer, with the change from the previous assessment.">
          <div className="grid gap-5 md:grid-cols-2">
            {DEPENDENCY.groups.map((g) => (
              <div key={g.id}>
                <div className="mb-1 text-xs font-medium text-muted-foreground">{g.title}</div>
                <ul className="space-y-1.5 text-sm">
                  {g.items.map((q) => (
                    <li key={q.id} className="flex items-center justify-between gap-4">
                      <span>{q.text}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="font-medium tabular">{dep.answers_json[q.id] ?? "—"}</span>
                        <Change current={dep.answers_json[q.id]} previous={depPrev?.answers_json[q.id]} digits={0} />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <HowCalculated><p>Each dimension = the average of its four questions (0–10). Reward comparison is worded so that higher means other activities feel less rewarding by comparison.</p></HowCalculated>
        </Section>
      )}
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Dependency"} />;
}
