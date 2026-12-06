"use client";

import Link from "next/link";
import { ArrowRight, ClipboardCheck, Stethoscope } from "lucide-react";
import { ClientPage } from "@/components/client-page";
import { getContext, getScreenings, getSeverity } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { previewSeverity } from "@/app/actions/assessments";
import { categoryOf, CATEGORY_NAME, DOMAINS, dimensionScoresOf, LEVELS } from "@/lib/analytics/severity";
import { round } from "@/lib/analytics/stats";
import { EXTERNAL_INSTRUMENTS, INSTRUMENTS, instrumentLabel, PROFESSIONAL_OUTCOMES } from "@/lib/instruments";
import { cn } from "@/lib/utils";
import { LinkButton, Notice, PageHeader } from "@/components/page";
import { CategoryChip, ConfidencePill, DimensionRow, DomainTiles, PositiveChip, relatedAnswers, ScoreBar, TierBadge } from "@/components/assessment/severity-ui";
import type { Screening } from "@/lib/types";
import { AssessmentTabs } from "./tabs";
import { RunAssessmentButton } from "./client";
import { ReportView } from "./report-view";

function TierCard({ n, kind, title, children, footer, className }: { n: 1 | 2 | 3; kind: string; title: string; children: React.ReactNode; footer?: React.ReactNode; className?: string }) {
  return (
    <section className={cn("flex flex-col rounded-xl border bg-card shadow-card", className)}>
      <div className="flex items-start gap-2.5 border-b px-4 py-3">
        <TierBadge n={n} />
        <div>
          <div className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{kind}</div>
          <h2 className="text-sm font-semibold">{title}</h2>
        </div>
      </div>
      <div className="flex-1 px-4 py-3.5">{children}</div>
      {footer && <div className="border-t px-4 py-2.5 text-sm">{footer}</div>}
    </section>
  );
}

function ScreeningLine({ s }: { s: Screening }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-1.5">
      <span>
        <span className="font-medium">{instrumentLabel(s.instrument)}</span>{" "}
        <span className="tabular">{s.total == null ? "—" : round(Number(s.total), 0)}{s.cutoff != null && <span className="text-muted-foreground"> / cut-off {round(Number(s.cutoff), 0)}</span>}</span>
        <span className="block text-xs text-muted-foreground">{formatDate(s.completed_on, "d MMM yyyy")}</span>
      </span>
      <PositiveChip positive={s.positive} />
    </li>
  );
}

async function load() {
  const [{ settings, today }, history, preview, scr] = await Promise.all([getContext(), getSeverity(), previewSeverity(), getScreenings()]);
  const saved = history[0] ?? null;
  const savedScores = saved ? dimensionScoresOf(saved) : null;
  const screenings = scr.rows;
  const latestOf = (key: string) => screenings.find((s) => s.instrument === key);
  const validated = (["bps", "csbd19"] as const).map((k) => latestOf(k)).filter((x): x is Screening => !!x);
  const external = screenings.filter((s) => s.kind === "external");
  const latestExternal = [...new Map(external.map((s) => [s.instrument, s])).values()].slice(0, 2);
  const professional = screenings.find((s) => s.kind === "professional") ?? null;
  const shownCategory = preview.category ?? (preview.computedLevel ? LEVELS[preview.computedLevel - 1].key : null);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Assess"
        title="Assessment and screening"
        description="A personal monitoring estimate from your own records, validated screening questionnaires, and any professional assessment — kept apart so you always know which kind of result you are looking at."
        actions={<><LinkButton href="/assessment/screening" variant="outline"><ClipboardCheck aria-hidden /> Screening</LinkButton><RunAssessmentButton /></>}
      />
      <AssessmentTabs />

      {!scr.available && (
        <Notice tone="warning">
          Validated screening needs one database update. Run <code>supabase/migrations/20261207000100_screening_and_assessment_v3.sql</code> in the Supabase SQL editor; everything else works already.
        </Notice>
      )}

      {/* The three kinds of result */}
      <div className="grid gap-4 lg:grid-cols-3">
        <TierCard n={1} kind="Personal monitoring estimate" title="From your own records"
          footer={<span className="text-xs text-muted-foreground">The app&apos;s own formula ({preview.formulaVersion}). Not a validated instrument and not a diagnosis.</span>}>
          <div className="flex items-baseline justify-between gap-3">
            <div className="text-xl font-semibold tracking-tight">{shownCategory ? CATEGORY_NAME[shownCategory] : "Not enough data yet"}</div>
            <div className="text-2xl font-semibold tabular">{preview.overallScore == null ? "—" : round(preview.overallScore, 0)}<span className="text-sm font-normal text-muted-foreground">/100</span></div>
          </div>
          <ScoreBar className="mt-3" score={preview.overallScore} category={shownCategory} previous={saved?.overall_score == null ? null : Number(saved.overall_score)} label="Overall estimate" />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <ConfidencePill level={preview.confidence.level} score={preview.confidence.score} />
            <span>{formatDate(preview.windowStart, "d MMM")} – {formatDate(preview.windowEnd, "d MMM")}</span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {saved ? <>Last saved {formatDate(saved.assessment_date, "d MMM yyyy")}: {categoryOf(saved) ? CATEGORY_NAME[categoryOf(saved)!] : "no estimate"}. </> : "Not saved yet. "}
            {preview.reason}
          </p>
        </TierCard>

        <TierCard n={2} kind="Validated screening" title="Recognised questionnaires"
          footer={<Link href="/assessment/screening" className="inline-flex items-center gap-1 text-primary hover:underline">{validated.length ? "Repeat or add a screening" : "Take the BPS (1 min) or CSBD-19 (4 min)"} <ArrowRight className="size-3.5" aria-hidden /></Link>}>
          {validated.length || latestExternal.length ? (
            <ul className="-my-1.5 divide-y text-sm">{[...validated, ...latestExternal].map((s) => <ScreeningLine key={s.id} s={s} />)}</ul>
          ) : (
            <p className="text-sm text-muted-foreground">No screening completed yet. The {INSTRUMENTS.bps.short} and {INSTRUMENTS.csbd19.short} are published, validated screens with fixed scoring and cut-offs; you can also enter a {EXTERNAL_INSTRUMENTS.ppcs18.short} total completed elsewhere.</p>
          )}
          <p className="mt-3 text-xs text-muted-foreground">A score above a cut-off means “worth a closer look”, not a diagnosis.</p>
        </TierCard>

        <TierCard n={3} kind="Professional assessment" title="Clinical diagnosis"
          footer={<Link href="/assessment/screening/record?kind=professional" className="inline-flex items-center gap-1 text-primary hover:underline">{professional ? "Record another" : "Record an assessment"} <ArrowRight className="size-3.5" aria-hidden /></Link>}>
          {professional ? (
            <div className="space-y-1 text-sm">
              <div className="font-medium">{PROFESSIONAL_OUTCOMES.find((o) => o.value === professional.outcome)?.label ?? "Outcome recorded"}</div>
              {professional.diagnosis && <div>{professional.diagnosis}</div>}
              <div className="text-xs text-muted-foreground">{professional.professional_role} · {formatDate(professional.completed_on, "d MMM yyyy")} · as recorded by you</div>
            </div>
          ) : (
            <div className="flex gap-3 text-sm text-muted-foreground">
              <Stethoscope className="mt-0.5 size-5 shrink-0" aria-hidden />
              <p>None recorded. Only a qualified clinician can diagnose compulsive sexual behaviour disorder (ICD-11 6C72) or any other condition. This app cannot.</p>
            </div>
          )}
        </TierCard>
      </div>

      {/* Profile */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Your current profile</h2>
            <p className="text-sm text-muted-foreground">Live from the last {settings.assessmentWindowDays} days ({formatDate(preview.windowStart, "d MMM")} – {formatDate(preview.windowEnd, "d MMM")}). Save it to keep it in your history.</p>
          </div>
          <div className="text-xs text-muted-foreground">
            {preview.sufficiency.checkins} check-ins · {preview.sufficiency.observedDays} recorded days · {preview.sufficiency.dimensionsWithData}/13 dimensions with data
          </div>
        </div>
        {!preview.sufficiency.ok && (
          <Notice tone="warning">
            <strong>Not enough data for an overall category yet.</strong> {preview.sufficiency.problems.join(" ")} Dimension scores below are still shown, each with its own confidence.
          </Notice>
        )}
        <DomainTiles domains={preview.domains} />
        {preview.report.profile?.statement && <p className="rounded-lg border-l-2 border-primary bg-primary/5 px-3 py-2 text-sm">{preview.report.profile.statement}</p>}
      </section>

      {/* Dimensions */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Thirteen dimensions</h2>
            <p className="text-sm text-muted-foreground">Each has its own classification and confidence. Open one to see exactly which records produced it and what is missing.{saved && " The dark marker shows your last saved estimate."}</p>
          </div>
          <div className="flex flex-wrap gap-1.5" aria-label="Category key">
            {LEVELS.map((l) => <CategoryChip key={l.key} category={l.key} />)}
          </div>
        </div>
        {DOMAINS.map((dm) => (
          <div key={dm.key} className="space-y-2">
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{dm.label}</h3>
            <div className="space-y-2">
              {preview.dimensions.filter((d) => d.domain === dm.key).map((d) => (
                <DimensionRow key={d.key} d={d} previous={savedScores?.[d.key] ?? null} related={relatedAnswers(d.key, screenings)} />
              ))}
            </div>
          </div>
        ))}
      </section>

      {/* Report */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Written report</h2>
          <p className="text-sm text-muted-foreground">Generated from the live estimate. Saving it stores this text exactly as shown, with the formula version, so it is never rewritten later.</p>
        </div>
        <ReportView report={preview.report} />
      </section>

      <Notice>
        <strong>What these results are.</strong> The monitoring estimate is a structured summary of your own records, using a documented formula that has not been clinically validated.
        Screening results come from published questionnaires and say whether a score is above a threshold the authors validated — they do not diagnose.
        Only a qualified professional can diagnose. A strong sexual interest, femdom fantasies, gooning or identity attachment are not disorders in themselves. Today: {formatDate(today)}.
      </Notice>
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title="Assessment" />;
}
