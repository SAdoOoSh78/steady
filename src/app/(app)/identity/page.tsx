"use client";

import { ClientPage } from "@/components/client-page";
import { Plus } from "lucide-react";
import { getControlAssessments, getIdentity, getSessions } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { IDENTITY } from "@/lib/questionnaires";
import { assessmentSeries } from "@/lib/analytics/series";
import { SERIES } from "@/lib/domain";
import { Meter, TimeChart } from "@/components/charts";
import { AssessmentHistory } from "@/components/assessment-history";
import { Change, EmptyState, HowCalculated, LinkButton, NOT_CLINICAL, Notice, PageHeader, Section } from "@/components/page";

async function load() {
  const [identity, sessions, controls] = await Promise.all([getIdentity(), getSessions(), getControlAssessments()]);
  const [id, idPrev] = identity;
  const control = controls[0] ?? null;
  const idItems = IDENTITY.groups[0].items;
  const distinctions = IDENTITY.groups[1].items;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Identity attachment"
        description="How closely femdom is connected to your self-image — kept separate from sexual interest, community belonging and behavioural control."
        actions={<LinkButton href="/identity/new"><Plus aria-hidden /> New assessment</LinkButton>}
      />
      <Notice>
        {NOT_CLINICAL} Having a sexual interest, identifying with a community or fantasy, and finding consumption hard to control are different things,
        and they are recorded separately. A high identity score describes how things feel now. It does not prove a permanent or fixed identity.
      </Notice>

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
          <Section title="Four different things, kept apart" description="None of these is combined with the others, and none of them alone is a problem or a disorder.">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-2 rounded-lg border p-3">
                <div className="text-sm font-medium">Sexual interest</div>
                <Meter label={distinctions[0].text} value={id.answers_json[distinctions[0].id] ?? null} max={10} />
              </div>
              <div className="space-y-2 rounded-lg border p-3">
                <div className="text-sm font-medium">Community / fantasy belonging</div>
                <Meter label={distinctions[1].text} value={id.answers_json[distinctions[1].id] ?? null} max={10} />
              </div>
              <div className="space-y-2 rounded-lg border p-3">
                <div className="text-sm font-medium">Identity</div>
                <Meter label="Identity attachment score" value={Number(id.identity_attachment_score)} max={10} />
              </div>
              <div className="space-y-2 rounded-lg border p-3">
                <div className="text-sm font-medium">Behavioural control</div>
                <Meter label={distinctions[2].text} value={id.answers_json[distinctions[2].id] ?? null} max={10} />
                <p className="text-xs text-muted-foreground">{control?.control_score != null ? `Latest control snapshot: ${Number(control.control_score).toFixed(0)}/100 (higher = more control).` : `${sessions.length} sessions recorded; see Loss of control.`}</p>
              </div>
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

    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Identity attachment"} />;
}
