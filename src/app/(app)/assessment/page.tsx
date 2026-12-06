"use client";

import { ClientPage } from "@/components/client-page";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { getContext, getSeverity } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { previewSeverity } from "@/app/actions/assessments";
import { bandName, categoryOf, CATEGORY_NAME, DIMENSIONS, dimensionScoresOf, LEVEL_BANDS, LEVEL_GATES, LEVELS } from "@/lib/analytics/severity";
import { round } from "@/lib/analytics/stats";
import { SERIES } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { Meter, RadarDims } from "@/components/charts";
import { EmptyState, HowCalculated, Notice, PageHeader, Section } from "@/components/page";
import type { AssessmentReport, SeverityAssessment } from "@/lib/types";
import { HistoryComparison, RunAssessmentButton } from "./client";
import { DeleteButton } from "@/components/delete-button";
import { deleteRecord } from "@/app/actions/records";

const DIR_TEXT = { improving: "improving", worsening: "worsening", stable: "stable", higher: "higher", lower: "lower", unknown: "no comparison" } as const;

function ReportView({ report }: { report: Partial<AssessmentReport> }) {
  return (
    <div className="space-y-5 text-sm">
      {report.summary && <p className="text-base leading-relaxed">{report.summary}</p>}
      {report.overallTrend && <p className="rounded-lg bg-muted/50 px-3 py-2">{report.overallTrend}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <h3 className="mb-1.5 flex items-center gap-1.5 font-medium"><AlertTriangle className="size-4 text-[color:var(--status-serious)]" aria-hidden /> Main warning indicators</h3>
          {report.warnings?.length ? (
            <ul className="space-y-2">{report.warnings.map((w, i) => <li key={i}><div>{w.text}</div>{w.evidence && <div className="text-xs text-muted-foreground">Because: {w.evidence}</div>}</li>)}</ul>
          ) : <p className="text-muted-foreground">No dimension is in the high range.</p>}
        </div>
        <div>
          <h3 className="mb-1.5 flex items-center gap-1.5 font-medium"><ShieldCheck className="size-4 text-[color:var(--status-good)]" aria-hidden /> Protective factors</h3>
          {report.protective?.length ? (
            <ul className="space-y-2">{report.protective.map((p, i) => <li key={i}><div>{p.text}</div>{p.evidence && <div className="text-xs text-muted-foreground">{p.evidence}</div>}</li>)}</ul>
          ) : <p className="text-muted-foreground">None identified from the recorded data yet.</p>}
        </div>
      </div>
      {report.changes && report.changes.some((c) => c.direction !== "unknown") && (
        <div>
          <h3 className="mb-1.5 font-medium">Changes since the previous estimate</h3>
          <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {report.changes.filter((c) => c.direction !== "unknown").map((c) => (
              <li key={c.dimension} className="flex justify-between gap-3">
                <span>{c.label}</span>
                <span className={cn("tabular", c.direction === "improving" && "text-[color:var(--status-good)]", c.direction === "worsening" && "text-[color:var(--status-critical)]", !["improving", "worsening"].includes(c.direction) && "text-muted-foreground")}>
                  {round(c.previous, 0)} → {round(c.current, 0)} · {DIR_TEXT[c.direction]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-3">
        <div>
          <h3 className="mb-1.5 font-medium">Evidence from your records</h3>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">{report.evidence?.map((e, i) => <li key={i}>{e}</li>)}</ul>
        </div>
        <div>
          <h3 className="mb-1.5 font-medium">Missing information</h3>
          {report.missing?.length ? <ul className="list-disc space-y-1 pl-5 text-muted-foreground">{report.missing.map((e, i) => <li key={i}>{e}</li>)}</ul> : <p className="text-muted-foreground">Nothing important is missing.</p>}
        </div>
        <div>
          <h3 className="mb-1.5 font-medium">Suggested next steps</h3>
          <ul className="list-disc space-y-1 pl-5">{report.nextSteps?.map((e, i) => <li key={i}>{e}</li>)}</ul>
        </div>
      </div>
    </div>
  );
}

function SavedSummary({ s }: { s: SeverityAssessment }) {
  const cat = categoryOf(s);
  const lvl = LEVELS.find((l) => l.key === cat);
  return (
    <div className="space-y-2">
      <div className="text-3xl font-semibold">{cat ? CATEGORY_NAME[cat] : "No estimate yet"}</div>
      {lvl && <p className="text-sm text-muted-foreground">{lvl.description}</p>}
      <dl className="grid grid-cols-2 gap-2 pt-2 text-sm">
        <div><dt className="text-xs text-muted-foreground">Overall</dt><dd className="font-medium tabular">{s.overall_score == null ? "—" : `${round(Number(s.overall_score), 0)}/100`}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Confidence</dt><dd className="font-medium">{s.confidence ? `${s.confidence} (${round(Number(s.confidence_score), 0)}%)` : "—"}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Window</dt><dd>{formatDate(s.window_start, "d MMM")} – {formatDate(s.window_end, "d MMM yy")}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Formula</dt><dd className="text-xs">{s.formula_version}</dd></div>
      </dl>
      <p className="pt-1 text-xs text-muted-foreground">{s.level_change_reason}</p>
    </div>
  );
}

async function load() {
  const [{ settings }, history, preview] = await Promise.all([getContext(), getSeverity(), previewSeverity()]);
  const saved = history[0] ?? null;
  const prevSaved = history[1] ?? null;
  const radar = DIMENSIONS.map((d) => ({
    label: d.label,
    latest: saved ? dimensionScoresOf(saved)[d.key] : null,
    previous: prevSaved ? dimensionScoresOf(prevSaved)[d.key] : null,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Estimated assessment and severity"
        description="Fourteen separate dimensions, an overall estimate and a written explanation of exactly why. Saved estimates are kept as history; a changed formula never rewrites them."
        actions={<RunAssessmentButton />}
      />
      <Notice>
        <strong>What this is — and is not.</strong> The app keeps four things apart: <em>self-reported indicators</em> (what you recorded),
        an <em>estimated severity</em> (this page: a monitoring estimate from those records), a <em>recognised clinical screening result</em> (none is
        implemented here), and a <em>professional diagnosis</em> (only a qualified clinician can make one). No score here proves pornography addiction or any
        disorder. A strong sexual interest, femdom fantasies, gooning or identity attachment are not disorders in themselves.
      </Notice>

      <div className="grid gap-4 lg:grid-cols-3">
        <Section title="Latest saved estimate" description={saved ? `Saved ${formatDate(saved.assessment_date)}` : "None saved yet"}>
          {saved ? <SavedSummary s={saved} /> : <p className="text-sm text-muted-foreground">Save an estimate once you have a couple of weeks of check-ins and the four questionnaires.</p>}
        </Section>
        <div className="lg:col-span-2">
          <RadarDims
            title="Dimensions (0–100)"
            description={saved ? `Saved ${formatDate(saved.assessment_date)}${prevSaved ? `, compared with ${formatDate(prevSaved.assessment_date)}` : ""}.` : undefined}
            data={radar}
            series={[{ key: "latest", label: "Latest", color: SERIES[1] }, ...(prevSaved ? [{ key: "previous", label: "Previous", color: SERIES[2] }] : [])]}
          />
        </div>
      </div>

      {saved && Object.keys(saved.report_json ?? {}).length > 0 && (
        <Section title="Assessment report" description={`As generated on ${formatDate(saved.assessment_date)} with ${saved.formula_version}.`}>
          <ReportView report={saved.report_json} />
        </Section>
      )}

      <Section title="Live estimate (not saved yet)" description={`Window ${formatDate(preview.windowStart)} – ${formatDate(preview.windowEnd)}. Open a dimension to see exactly which records produced it.`}>
        <div className={cn("mb-4 rounded-lg border p-3 text-sm", preview.sufficiency.ok ? "bg-muted/40" : "border-[color:var(--status-warning)]/50 bg-[color:var(--status-warning)]/10")}>
          <div className="font-medium">Data check: {preview.sufficiency.ok ? "enough data" : "not enough data yet"} · confidence {preview.confidence.level} ({preview.confidence.score}%)</div>
          <div className="text-muted-foreground">
            {preview.sufficiency.checkins} check-ins (need {settings.minCheckins}) · {preview.sufficiency.observedDays} recorded days (need {settings.minObservedDays}) · {preview.sufficiency.dimensionsWithData} of {DIMENSIONS.length} dimensions with data (need {settings.minDimensions})
          </div>
          {preview.overallScore != null && <div className="mt-1">Overall {preview.overallScore} → “{preview.computedLevel ? LEVELS[preview.computedLevel - 1].name : "—"}”. If saved now: {preview.category ? `“${CATEGORY_NAME[preview.category]}”` : "no estimate"}.</div>}
          <div className="mt-1 text-xs text-muted-foreground">{preview.reason}</div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {preview.dimensions.map((d) => (
            <details key={d.key} className="rounded-lg border px-3 py-2.5">
              <summary className="cursor-pointer list-none">
                <Meter label={`${d.label}${d.score != null ? ` · ${bandName(d.score)}` : ""}`} value={d.score} />
                {d.missing && <div className="mt-1 text-xs text-muted-foreground">{d.missing}</div>}
              </summary>
              <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                {d.inputs.map((i) => (
                  <li key={i.label} className="flex justify-between gap-3">
                    <span>{i.label}{i.note ? ` (${i.note})` : ""}</span>
                    <span className="tabular text-foreground">{i.value == null ? "no data" : round(i.value, 1)}</span>
                  </li>
                ))}
                <li className="pt-1">Dimension = average of the inputs that have data · weight in the overall estimate ×{d.weight}.</li>
              </ul>
            </details>
          ))}
        </div>
        <details className="mt-4 rounded-lg border px-3 py-2.5 text-sm">
          <summary className="cursor-pointer font-medium">Preview of the written report</summary>
          <div className="mt-3"><ReportView report={preview.report} /></div>
        </details>
        <HowCalculated title="How are the estimate and categories assigned?">
          <p>Overall = weighted average of the dimensions that have data. Control, compulsive-pattern and functional dimensions weigh ×2; consumption, preoccupation, difficulty stopping and control attempts ×1.5; reliance, perceived dependency, gooning continuation and intrusive thoughts ×1; emotional, companionship and identity attachment ×0.5 (attachment alone is not treated as harm).</p>
          <p>Bands: {LEVEL_BANDS.map((b, i) => `${LEVELS[i].name} from ${b}`).join(", ")}. “High” also needs a control-related dimension ≥ {LEVEL_GATES[4].control} and functional impairment ≥ {LEVEL_GATES[4].functional_impairment}; “Very high” needs ≥ {LEVEL_GATES[5].control} and ≥ {LEVEL_GATES[5].functional_impairment}.</p>
          <p>Progression rules (Settings): at least {settings.minCheckins} check-ins and {settings.minObservedDays} recorded days in the last {settings.assessmentWindowDays} days, {settings.minDimensions} dimensions with data, questionnaires no older than {settings.questionnaireMaxAgeDays} days, {settings.minDaysBetweenLevelChanges} days between category changes and a {settings.levelHysteresis}-point margin at band boundaries.</p>
          <p>Confidence = average of: share of dimensions with data, check-in coverage (75% of days = full), share of recorded days and recent questionnaires (out of 4). Below 50% is low, 75% and above is high.</p>
          <p>Full formulas: docs/FORMULAS.md.</p>
        </HowCalculated>
      </Section>

      <Section title="History and comparison" description="Every saved estimate is kept, including when scores improve. Compare across weeks, months, quarters or years.">
        <HistoryComparison history={history} />
        {history.length > 0 && (
          <div className="mt-4 space-y-2">
            {history.map((h) => (
              <details key={h.id} className="rounded-lg border">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-5 gap-y-1 px-3 py-2.5 text-sm">
                  <span className="font-medium">{formatDate(h.assessment_date)}</span>
                  <span>{categoryOf(h) ? CATEGORY_NAME[categoryOf(h)!] : "No estimate"}</span>
                  <span className="text-muted-foreground">overall {h.overall_score == null ? "—" : round(Number(h.overall_score), 0)}</span>
                  <span className="text-muted-foreground">confidence {h.confidence ?? "—"}</span>
                  <span className="text-xs text-muted-foreground">{h.formula_version}</span>
                </summary>
                <div className="space-y-3 border-t px-3 py-3">
                  <ReportView report={h.report_json ?? {}} />
                  {!Object.keys(h.report_json ?? {}).length && <p className="text-sm text-muted-foreground">{h.level_change_reason}</p>}
                  <DeleteButton action={deleteRecord.bind(null, "severity", h.id)} what="this saved estimate (only if it was saved by mistake — history is otherwise kept)" />
                </div>
              </details>
            ))}
          </div>
        )}
        {!history.length && <EmptyState title="No saved estimates yet" description="Save one when you have a few weeks of data. A weekly or fortnightly rhythm works well." />}
      </Section>

      <Section title="Clinical screening pathway (information only)" description="Source: World Health Organization, ICD-11, code 6C72 Compulsive sexual behaviour disorder (CSBD). Paraphrased; no diagnosis is made here.">
        <div className="space-y-3 text-sm">
          <p>In ICD-11, CSBD describes a <strong>persistent pattern of failure to control intense, repetitive sexual impulses or urges</strong>, resulting in repetitive sexual behaviour over an extended period (for example six months or more), that causes <strong>marked distress or significant impairment</strong> in personal, family, social, educational, occupational or other important areas of life. Features can include the behaviour becoming a central focus to the point of neglecting health, other interests or responsibilities; many unsuccessful efforts to reduce it; and continuing despite adverse consequences or little satisfaction.</p>
          <p>Distress that is entirely about moral judgement or disapproval of sexual interests is not enough on its own, and the amount of pornography watched — hours alone — does not establish CSBD. A qualified clinician has to assess the criteria in the context of your whole life.</p>
          <p className="font-medium">What in your records relates to these themes (for a conversation with a professional, not a verdict):</p>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            <li>Failure to control: loss of control {round(preview.scores.loss_of_control, 0) ?? "—"}, repeated unsuccessful attempts {round(preview.scores.control_attempts, 0) ?? "—"} (0–100).</li>
            <li>Central focus / neglect: functional impairment {round(preview.scores.functional_impairment, 0) ?? "—"}, sexual preoccupation {round(preview.scores.sexual_preoccupation, 0) ?? "—"}.</li>
            <li>Continuing despite consequences: compulsive-pattern indicators {round(preview.scores.compulsive_pattern, 0) ?? "—"}.</li>
            <li>Duration: the estimate covers {settings.assessmentWindowDays} days; your historical baseline (Settings → Baseline) describes earlier periods.</li>
            <li>Distress: recorded separately in the daily check-in (“distress about my consumption”).</li>
          </ul>
          <p className="text-muted-foreground">No validated screening questionnaire is included in this app. If one is used, it should be in its original wording and scoring, with the permissions it requires, and read together with a professional.</p>
        </div>
      </Section>

      <Section title="The five estimated categories">
        <ol className="space-y-3">
          {LEVELS.map((l) => (
            <li key={l.level} className={cn("rounded-lg border p-3 text-sm", saved && categoryOf(saved) === l.key && "border-primary")}>
              <div className="font-medium">{l.name}</div>
              <p className="text-muted-foreground">{l.description}</p>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-muted-foreground">These categories are monitoring estimates, not validated clinical severity stages.</p>
      </Section>
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Estimated assessment"} />;
}
