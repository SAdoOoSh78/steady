"use client";

import { ClientPage } from "@/components/client-page";
import { Plus } from "lucide-react";
import { getCheckins, getContext, getFunctional, getSessions } from "@/lib/data";
import { addDays, formatDate, formatHours } from "@/lib/dates";
import { FUNCTIONAL, FUNCTIONAL_DOMAINS, FUNCTIONAL_DOMAIN_LABEL } from "@/lib/questionnaires";
import { FUNCTIONAL_COLUMN, impactCategory, IMPACT_CATEGORY_LABEL } from "@/lib/analytics/questionnaire-scoring";
import { assessmentSeries } from "@/lib/analytics/series";
import { mean, round } from "@/lib/analytics/stats";
import { SERIES } from "@/lib/domain";
import type { FunctionalImpact } from "@/lib/types";
import { Meter, TimeChart } from "@/components/charts";
import { AssessmentHistory } from "@/components/assessment-history";
import { Change, EmptyState, fmt, HowCalculated, LinkButton, NOT_CLINICAL, Notice, PageHeader, Section, StatCard, StatGrid } from "@/components/page";

const col = (r: FunctionalImpact, d: (typeof FUNCTIONAL_DOMAINS)[number]) => {
  const v = (r as unknown as Record<string, number | null>)[FUNCTIONAL_COLUMN[d]];
  return v == null ? null : Number(v);
};

async function load() {
  const { today } = await getContext();
  const from = addDays(today, -27);
  const [rows, checkins, sessions] = await Promise.all([getFunctional(), getCheckins({ from, to: today }), getSessions({ from, to: today })]);
  const [latest, prev] = rows;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Functional impact"
        description="How consumption affects education, work, sleep, social life and personal development."
        actions={<LinkButton href="/impact/new"><Plus aria-hidden /> New assessment</LinkButton>}
      />
      <Notice>Impact categories (none, mild, moderate, significant, severe) are personal monitoring categories, not medical classifications.</Notice>

      {!latest ? (
        <EmptyState title="No functional impact assessment yet" action={<LinkButton href="/impact/new">Start assessment</LinkButton>} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Section title="Overall impact" description={`Assessment of ${formatDate(latest.assessment_date)}`}>
            <div className="text-4xl font-semibold tabular">{fmt(latest.overall_impact == null ? null : Number(latest.overall_impact), 0)}<span className="text-lg text-muted-foreground"> / 100</span></div>
            <div className="mt-1 text-sm">{latest.overall_impact != null && IMPACT_CATEGORY_LABEL[impactCategory(Number(latest.overall_impact))!]}</div>
            <div className="mt-1"><Change current={latest.overall_impact == null ? null : Number(latest.overall_impact)} previous={prev?.overall_impact == null ? null : Number(prev.overall_impact)} goodWhen="lower" /> <span className="text-xs text-muted-foreground">vs previous</span></div>
            <HowCalculated>
              <p>Each area = average of its questions × 10 (0–100). Areas marked not applicable are left out. Overall = average of the areas that apply.</p>
              <p>Categories: under 5 none · 5–24 mild · 25–49 moderate · 50–74 significant · 75 and above severe.</p>
              <p>{NOT_CLINICAL}</p>
            </HowCalculated>
          </Section>
          <Section title="By area" className="lg:col-span-2">
            <div className="space-y-4">
              {FUNCTIONAL_DOMAINS.map((d) => {
                const v = col(latest, d);
                return (
                  <div key={d}>
                    <Meter label={FUNCTIONAL_DOMAIN_LABEL[d]} value={v} />
                    <div className="mt-0.5 text-xs text-muted-foreground">{v == null ? "Not applicable" : IMPACT_CATEGORY_LABEL[impactCategory(v)!]}</div>
                  </div>
                );
              })}
            </div>
          </Section>
        </div>
      )}

      <TimeChart
        title="Impact over time" description="One point per assessment (0–100)."
        data={assessmentSeries(rows, Object.fromEntries([["overall", (r: FunctionalImpact) => r.overall_impact], ...FUNCTIONAL_DOMAINS.map((d) => [d, (r: FunctionalImpact) => col(r, d)])]))}
        series={[{ key: "overall", label: "Overall", color: SERIES[1] }, ...FUNCTIONAL_DOMAINS.map((d, i) => ({ key: d, label: FUNCTIONAL_DOMAIN_LABEL[d], color: SERIES[(i + 2) as 2 | 3 | 4 | 5 | 6] }))]}
        yMax={100} xLabel="Assessment"
      />

      <Section title="From your daily records (last 28 days)" description={`Based on ${checkins.length} check-ins and ${sessions.length} sessions. Days without a check-in are not counted.`}>
        <StatGrid>
          <StatCard label="Study per day" value={fmt(mean(checkins.map((c) => (c.study_hours == null ? null : Number(c.study_hours)))), 1, "h")} sub="on days recorded" />
          <StatCard label="Work per day" value={fmt(mean(checkins.map((c) => (c.work_hours == null ? null : Number(c.work_hours)))), 1, "h")} />
          <StatCard label="Average sleep" value={(() => { const m = mean(checkins.map((c) => c.sleep_duration)); return m == null ? "—" : formatHours(m); })()} />
          <StatCard label="Tasks postponed" value={checkins.reduce((a, c) => a + (c.tasks_postponed ?? 0), 0)} sub="because of femdom" />
          <StatCard label="Commitments interfered" value={checkins.filter((c) => c.interfered_commitments).length} sub="days" />
          <StatCard label="Bedtime delayed" value={checkins.filter((c) => c.consumption_delayed_bedtime).length} sub="days" />
          <StatCard label="Sleep sacrificed" value={sessions.filter((s) => s.sacrificed_sleep).length} sub="sessions" />
          <StatCard label="Study/work postponed" value={sessions.filter((s) => s.postponed_study_work).length} sub="sessions" />
          <StatCard label="Plans cancelled" value={sessions.filter((s) => s.cancelled_plans).length} sub="sessions" />
          <StatCard label="Social time per day" value={fmt(round(mean(checkins.map((c) => c.social_interaction_minutes)), 0), 0, " min")} />
        </StatGrid>
      </Section>

      <Section title="History">
        <AssessmentHistory kind="functional" rows={rows} questionnaire={FUNCTIONAL} getAnswers={(r) => r.answers_json?.answers ?? {}}
          columns={[{ label: "Overall", get: (r) => r.overall_impact, digits: 0 }, ...FUNCTIONAL_DOMAINS.map((d) => ({ label: FUNCTIONAL_DOMAIN_LABEL[d], get: (r: FunctionalImpact) => col(r, d), digits: 0 }))]} />
      </Section>
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Functional impact"} />;
}
