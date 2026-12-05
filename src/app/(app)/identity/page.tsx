"use client";

import { ClientPage } from "@/components/client-page";
import { Plus } from "lucide-react";
import { getDependency, getIdentity } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { DEPENDENCY, IDENTITY } from "@/lib/questionnaires";
import { assessmentSeries } from "@/lib/analytics/series";
import { SERIES } from "@/lib/domain";
import { Meter, TimeChart } from "@/components/charts";
import { AssessmentHistory } from "@/components/assessment-history";
import { Change, EmptyState, HowCalculated, LinkButton, NOT_CLINICAL, Notice, PageHeader, Section } from "@/components/page";

async function load() {
  const [identity, dependency] = await Promise.all([getIdentity(), getDependency()]);
  const [id, idPrev] = identity;
  const [dep, depPrev] = dependency;
  const idItems = IDENTITY.groups[0].items;
  const distinctions = IDENTITY.groups[1].items;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Identity & dependency"
        description="Two separate trackers: how connected femdom is to your self-image, and how much you rely on it psychologically."
        actions={
          <>
            <LinkButton href="/identity/new"><Plus aria-hidden /> Identity</LinkButton>
            <LinkButton href="/identity/dependency/new" variant="outline"><Plus aria-hidden /> Dependency</LinkButton>
          </>
        }
      />
      <Notice>
        {NOT_CLINICAL} Having a sexual interest, identifying with a community or fantasy, and finding consumption hard to control are different things,
        and they are recorded separately. A high identity score describes how things feel now. It does not prove a permanent or fixed identity.
      </Notice>

      {/* ---------------- Identity ---------------- */}
      <h2 className="text-lg font-semibold">Identity attachment</h2>
      {!id ? (
        <EmptyState title="No identity assessment yet" action={<LinkButton href="/identity/new">Start assessment</LinkButton>} />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <Section title="Current score" description={`Assessment of ${formatDate(id.assessment_date)}`}>
              <div className="text-4xl font-semibold tabular">{Number(id.identity_attachment_score).toFixed(1)}<span className="text-lg text-muted-foreground"> / 10</span></div>
              <div className="mt-1"><Change current={Number(id.identity_attachment_score)} previous={idPrev ? Number(idPrev.identity_attachment_score) : null} /> <span className="text-xs text-muted-foreground">vs previous</span></div>
              <div className="mt-4 space-y-3">
                <Meter label="Identity association" value={Number(id.identity_association_score)} max={10} />
                <Meter label="Belonging" value={Number(id.belonging_score)} max={10} />
                <Meter label="Concern about losing it" value={Number(id.identity_loss_concern)} max={10} />
              </div>
              <HowCalculated>
                <p>Identity attachment = average of the 7 identity questions. Association = questions 1, 2, 5 and 7; belonging = question 4; concern about losing it = questions 3 and 6.</p>
                <p>The three &quot;keeping things separate&quot; questions are never included in this score.</p>
              </HowCalculated>
            </Section>
            <Section title="Individual questions" description="Latest answer, with the change from the previous assessment." className="lg:col-span-2">
              <ul className="space-y-2 text-sm">
                {idItems.map((q) => (
                  <li key={q.id} className="flex items-center justify-between gap-4">
                    <span>{q.text}</span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="font-medium tabular">{id.answers_json[q.id] ?? "—"}</span>
                      <Change current={id.answers_json[q.id]} previous={idPrev?.answers_json[q.id]} digits={0} />
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          </div>
          <Section title="Kept separate from the identity score">
            <div className="grid gap-4 sm:grid-cols-3">
              {distinctions.map((q) => <Meter key={q.id} label={q.text} value={id.answers_json[q.id] ?? null} max={10} />)}
            </div>
          </Section>
          <TimeChart
            title="Identity attachment over time" description="One point per assessment."
            data={assessmentSeries(identity, { score: (r) => r.identity_attachment_score, association: (r) => r.identity_association_score, belonging: (r) => r.belonging_score, loss: (r) => r.identity_loss_concern })}
            series={[{ key: "score", label: "Identity attachment", color: SERIES[1] }, { key: "association", label: "Association", color: SERIES[2] }, { key: "belonging", label: "Belonging", color: SERIES[3] }, { key: "loss", label: "Loss concern", color: SERIES[4] }]}
            yMax={10} xLabel="Assessment"
          />
        </>
      )}
      <Section title="Identity history">
        <AssessmentHistory kind="identity" rows={identity} questionnaire={IDENTITY} getAnswers={(r) => r.answers_json}
          columns={[{ label: "Score", get: (r) => r.identity_attachment_score }, { label: "Association", get: (r) => r.identity_association_score }, { label: "Belonging", get: (r) => r.belonging_score }, { label: "Loss concern", get: (r) => r.identity_loss_concern }]} />
      </Section>

      {/* ---------------- Dependency ---------------- */}
      <h2 className="pt-4 text-lg font-semibold">Dependency and psychological reliance</h2>
      {!dep ? (
        <EmptyState title="No dependency assessment yet" action={<LinkButton href="/identity/dependency/new">Start assessment</LinkButton>} />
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
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Identity & dependency"} />;
}
