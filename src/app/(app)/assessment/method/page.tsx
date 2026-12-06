"use client";

import { ClientPage } from "@/components/client-page";
import { getContext } from "@/lib/data";
import { DIMENSIONS, DOMAINS, FORMULA_VERSION, LEVEL_BANDS, LEVEL_GATES, LEVELS } from "@/lib/analytics/severity";
import { EXTERNAL_INSTRUMENTS, INSTRUMENTS } from "@/lib/instruments";
import { PageHeader, Section } from "@/components/page";
import { CategoryChip, TierBadge } from "@/components/assessment/severity-ui";
import { AssessmentTabs } from "../tabs";

function Source({ citation, doi, license }: { citation: string; doi: string | null; license?: string }) {
  return (
    <li className="text-sm">
      {citation}{" "}
      {doi && <a className="text-primary hover:underline" href={`https://doi.org/${doi}`} target="_blank" rel="noreferrer noopener">doi:{doi}</a>}
      {license && <span className="block text-xs text-muted-foreground">{license}</span>}
    </li>
  );
}

async function load() {
  const { settings } = await getContext();
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Assess" title="Method and sources" description="How each kind of result is produced, what it can and cannot tell you, and where the validated instruments come from." />
      <AssessmentTabs />

      <div className="grid gap-4 lg:grid-cols-3">
        {[
          { n: 1 as const, t: "Personal monitoring estimate", d: "Calculated by this app from your sessions, check-ins, urges, questionnaires, goals and planner. The formula is documented and versioned but has not been clinically validated. It describes your recorded pattern and how it changes; it cannot tell you whether a disorder is present." },
          { n: 2 as const, t: "Validated screening result", d: "A published questionnaire with fixed wording, scoring and a cut-off that its authors tested against a reference group. A score at or above the cut-off means a higher likelihood that a clinical assessment would find a problem — it is not a diagnosis, and a score below it does not rule one out." },
          { n: 3 as const, t: "Professional diagnosis", d: "Only a qualified clinician can diagnose compulsive sexual behaviour disorder (ICD-11 6C72) after a clinical interview that considers your whole situation. The app can store what a professional concluded, as you report it, but never produces a diagnosis itself." },
        ].map((x) => (
          <div key={x.n} className="rounded-xl border bg-card p-4 shadow-card">
            <div className="mb-2 flex items-center gap-2"><TierBadge n={x.n} /><h2 className="text-sm font-semibold">{x.t}</h2></div>
            <p className="text-sm leading-relaxed text-muted-foreground">{x.d}</p>
          </div>
        ))}
      </div>

      <Section title={`The monitoring estimate (${FORMULA_VERSION})`} description="Every number on the overview can be traced to the records listed in its dimension.">
        <div className="space-y-4 text-sm leading-relaxed">
          <p><strong>Dimensions.</strong> Thirteen dimensions, each scored 0–100 as the average of the measures behind it that have data. Ratings on 0–10 are multiplied by 10; shares are percentages of the relevant records; counts are scaled to a stated ceiling. A measure with no data is left out — it is never counted as zero.</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-sm">
              <thead className="text-xs text-muted-foreground"><tr className="text-left"><th className="py-1 font-medium">Dimension</th><th className="py-1 font-medium">Domain</th><th className="py-1 text-right font-medium">Weight</th><th className="py-1 pl-4 font-medium">What it describes</th></tr></thead>
              <tbody>
                {DIMENSIONS.map((d) => (
                  <tr key={d.key} className="border-t align-top">
                    <td className="py-1.5 pr-3 font-medium">{d.label}</td>
                    <td className="py-1.5 pr-3 text-muted-foreground">{DOMAINS.find((x) => x.key === d.domain)?.label}</td>
                    <td className="py-1.5 text-right tabular">×{d.weight}</td>
                    <td className="py-1.5 pl-4 text-muted-foreground">{d.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p><strong>Classification.</strong> Each dimension, each domain and the overall score use the same bands: {LEVELS.map((l, i) => `${l.short.toLowerCase()} from ${LEVEL_BANDS[i]}`).join(", ")}. Attachment dimensions carry a low weight (×0.5): attachment alone is not treated as harm.</p>
          <div className="flex flex-wrap gap-1.5">{LEVELS.map((l) => <CategoryChip key={l.key} category={l.key} />)}</div>
          <p><strong>Overall estimate.</strong> The weighted average of the dimensions with data. “High” also requires a control-related dimension ≥ {LEVEL_GATES[4].control} and functional impairment ≥ {LEVEL_GATES[4].functional_impairment}; “Very high” requires ≥ {LEVEL_GATES[5].control} and ≥ {LEVEL_GATES[5].functional_impairment}. Lots of use or strong attachment without loss of control and impact therefore cannot reach the top categories.</p>
          <p><strong>Confidence per dimension.</strong> For each measure: 0 when it has no data, otherwise the number of observations behind it divided by the number needed for full weight (for example 14 check-ins, 10 sessions or one recent questionnaire), capped at 1. The dimension&apos;s confidence is the average across its measures: 70% or more is high, 40–69% moderate, below 40% low.</p>
          <p><strong>Overall confidence.</strong> The average of: the 13 dimension confidences, check-in coverage (75% of days = full), the share of days with any record, and the number of the four questionnaires completed in the last {settings.questionnaireMaxAgeDays} days.</p>
          <p><strong>Progression rules (Settings).</strong> An overall category needs at least {settings.minCheckins} check-ins and {settings.minObservedDays} recorded days in the last {settings.assessmentWindowDays} days and {settings.minDimensions} dimensions with data. A category changes only after {settings.minDaysBetweenLevelChanges} days and when the score is at least {settings.levelHysteresis} points past the boundary.</p>
          <p><strong>Comparison with screening.</strong> The latest BPS, CSBD-19 and PPCS-18 results are compared with the control-related and impact dimensions and described as consistent, different, or mid-range. They are never used as inputs, so the two remain independent checks on each other.</p>
        </div>
      </Section>

      <Section title="Validated screening instruments" description="Wording, response values, scoring and cut-offs are taken from the published articles.">
        <div className="grid gap-4 lg:grid-cols-2">
          {Object.values(INSTRUMENTS).map((i) => (
            <div key={i.key} className="space-y-2 rounded-xl border p-4 text-sm">
              <h3 className="font-semibold">{i.name} ({i.short})</h3>
              <p className="text-muted-foreground">{i.measures}</p>
              <p><strong>Scoring.</strong> {i.items.length} items, each {i.scale[0].value}–{i.scale.at(-1)!.value}; total = sum ({i.range[0]}–{i.range[1]}); no item is reverse-scored; all items are required. Cut-off: {i.cutoff} or higher.</p>
              <p><strong>Accuracy.</strong> {i.accuracy}</p>
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">{i.limitations.map((l) => <li key={l}>{l}</li>)}</ul>
              {i.instructionNote && <p className="text-xs text-muted-foreground">{i.instructionNote}</p>}
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm text-muted-foreground">{EXTERNAL_INSTRUMENTS.ppcs18.short}: {EXTERNAL_INSTRUMENTS.ppcs18.note} Cut-off {EXTERNAL_INSTRUMENTS.ppcs18.cutoff} or higher (range {EXTERNAL_INSTRUMENTS.ppcs18.range?.join("–")}).</p>
      </Section>

      <Section title="ICD-11: compulsive sexual behaviour disorder (information only)" description="World Health Organization, ICD-11, code 6C72. Paraphrased.">
        <div className="space-y-3 text-sm leading-relaxed">
          <p>CSBD is characterised by a <strong>persistent pattern of failure to control intense, repetitive sexual impulses or urges</strong>, resulting in repetitive sexual behaviour over an extended period (for example six months or more), that causes <strong>marked distress or significant impairment</strong> in personal, family, social, educational, occupational or other important areas of functioning. Features can include sexual activity becoming a central focus to the point of neglecting health, other interests or responsibilities; many unsuccessful efforts to reduce it; and continuing despite adverse consequences or little satisfaction.</p>
          <p>Distress that is entirely related to moral judgements and disapproval about sexual impulses, urges or behaviours is not sufficient on its own. The amount of pornography watched does not by itself establish the disorder.</p>
        </div>
      </Section>

      <Section title="Sources">
        <ul className="space-y-3">
          {Object.values(INSTRUMENTS).map((i) => <Source key={i.key} citation={i.citation} doi={i.doi} license={i.license} />)}
          <Source citation={EXTERNAL_INSTRUMENTS.ppcs18.citation} doi={EXTERNAL_INSTRUMENTS.ppcs18.doi} />
          <Source citation="World Health Organization. (2019/2022). International Classification of Diseases, 11th Revision (ICD-11), 6C72 Compulsive sexual behaviour disorder." doi={null} />
        </ul>
      </Section>
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title="Method and sources" />;
}
