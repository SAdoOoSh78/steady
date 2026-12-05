"use client";

import { ClientPage } from "@/components/client-page";
import {
  getCheckins, getContext, getControlAssessments, getDependency, getEmotional, getFunctional, getGoals, getIdentity, getSessions, getSeverity,
} from "@/lib/data";
import { addDays, formatDate } from "@/lib/dates";
import { computeSeverity, DIMENSIONS, dimensionScoresOf, IMPROVEMENT_WHEN_LOWER, LEVEL_BANDS, LEVEL_GATES, LEVELS } from "@/lib/analytics/severity";
import { computeControl } from "@/lib/analytics/control";
import { round } from "@/lib/analytics/stats";
import { SERIES } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { Meter, RadarDims } from "@/components/charts";
import { Change, EmptyState, fmt, HowCalculated, NOT_CLINICAL, Notice, PageHeader, Section } from "@/components/page";
import { ControlSnapshotForm, RunAssessmentButton } from "./client";

async function load() {
  const { settings, today } = await getContext();
  const from = addDays(today, -Math.max(settings.assessmentWindowDays, 90));
  const [sessions, checkins, emotional, identity, dependency, functional, goals, history, controls] = await Promise.all([
    getSessions({ from }), getCheckins({ from }), getEmotional(), getIdentity(), getDependency(), getFunctional(), getGoals(), getSeverity(), getControlAssessments(),
  ]);
  const preview = computeSeverity({ sessions, checkins, emotional, identity, dependency, functional, goals, previous: history, settings, today });
  const control = computeControl(sessions, goals, addDays(today, -27), today);
  const saved = history[0];
  const savedLevel = history.find((h) => h.overall_monitoring_level != null);
  const prevSaved = history[1];

  const radar = DIMENSIONS.map((d) => ({
    label: d.label,
    latest: saved ? dimensionScoresOf(saved)[d.key] : null,
    previous: prevSaved ? dimensionScoresOf(prevSaved)[d.key] : null,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Self-assessment"
        description="Combines behavioural, emotional and functional indicators into eight separate dimensions and a descriptive personal monitoring level."
        actions={<RunAssessmentButton />}
      />
      <Notice>
        {NOT_CLINICAL} The levels are personal monitoring descriptions, not validated clinical stages. They do not diagnose pornography addiction,
        compulsive sexual behaviour disorder or any other condition. Improvement here means better control, less unwanted preoccupation, less
        interference and better wellbeing. Deeper attachment or more consumption is never counted as progress.
      </Notice>

      <div className="grid gap-4 lg:grid-cols-3">
        <Section title="Current monitoring level" description={savedLevel ? `Saved ${formatDate(savedLevel.assessment_date)}` : "No level assigned yet"}>
          {savedLevel ? (
            <>
              <div className="text-4xl font-semibold">Level {savedLevel.overall_monitoring_level}</div>
              <div className="mt-1 font-medium">{LEVELS[savedLevel.overall_monitoring_level! - 1].name}</div>
              <p className="mt-2 text-sm text-muted-foreground">{LEVELS[savedLevel.overall_monitoring_level! - 1].description}</p>
              <p className="mt-3 text-xs text-muted-foreground">{savedLevel.level_change_reason}</p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">A level is assigned once enough data has been collected. See the data check below.</p>
          )}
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

      <Section
        title="If you saved a self-assessment now"
        description={`Window ${formatDate(preview.windowStart)} – ${formatDate(preview.windowEnd)}. Open each dimension to inspect its inputs.`}
      >
        <div className={cn("mb-4 rounded-lg border p-3 text-sm", preview.sufficiency.ok ? "bg-muted/40" : "border-[color:var(--status-warning)]/50 bg-[color:var(--status-warning)]/10")}>
          <div className="font-medium">Data check: {preview.sufficiency.ok ? "enough data" : "not enough data yet"}</div>
          <div className="text-muted-foreground">
            {preview.sufficiency.checkins} check-ins (need {settings.minCheckins}) · {preview.sufficiency.observedDays} recorded days (need {settings.minObservedDays}) · {preview.sufficiency.dimensionsWithData} of 8 dimensions with data (need {settings.minDimensions})
          </div>
          {preview.overallScore != null && <div className="mt-1">Overall score {preview.overallScore} → scores point to level {preview.computedLevel}. Result: {preview.level ? `level ${preview.level}` : "no level"}.</div>}
          <div className="mt-1 text-xs text-muted-foreground">{preview.reason}</div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {preview.dimensions.map((d) => (
            <details key={d.key} className="rounded-lg border px-3 py-2.5">
              <summary className="cursor-pointer list-none">
                <Meter label={d.label} value={d.score} />
                {d.missing && <div className="mt-1 text-xs text-muted-foreground">{d.missing}</div>}
              </summary>
              <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                {d.inputs.map((i) => (
                  <li key={i.label} className="flex justify-between gap-3">
                    <span>{i.label}{i.note ? ` (${i.note})` : ""}</span>
                    <span className="tabular text-foreground">{i.value == null ? "no data" : round(i.value, 1)}</span>
                  </li>
                ))}
                <li className="pt-1">Dimension score = average of the inputs that have data.</li>
              </ul>
            </details>
          ))}
        </div>
        <HowCalculated title="How are levels assigned?">
          <p>Overall score = average of the dimensions that have data. Bands: {LEVEL_BANDS.map((b, i) => `level ${i + 1} from ${b}`).join(", ")}.</p>
          <p>Level 4 also requires loss of control ≥ {LEVEL_GATES[4].loss_of_control} and functional impairment ≥ {LEVEL_GATES[4].functional_impairment}; level 5 requires ≥ {LEVEL_GATES[5].loss_of_control} and ≥ {LEVEL_GATES[5].functional_impairment}. Both descriptions centre on control and interference with life.</p>
          <p>Progression rules (editable in Settings): at least {settings.minCheckins} check-ins and {settings.minObservedDays} recorded days in the last {settings.assessmentWindowDays} days; at least {settings.minDimensions} dimensions with data; questionnaires no older than {settings.questionnaireMaxAgeDays} days; at least {settings.minDaysBetweenLevelChanges} days between level changes; and the score must clear a band boundary by {settings.levelHysteresis} points. Otherwise the previous level is kept and the reason is recorded.</p>
          <p>Full formulas: docs/FORMULAS.md in the project.</p>
        </HowCalculated>
      </Section>

      <Section title="Personal control score" description={`Last 28 days · ${control.sessions} sessions. Every component is shown; nothing is hidden in the total.`}>
        {control.sessions === 0 ? (
          <EmptyState title="No sessions in the last 28 days" description="The control score is only calculated from sessions. Days without sessions are neither rewarded nor penalised." />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <div className="text-4xl font-semibold tabular">{fmt(control.controlScore, 0)}<span className="text-lg text-muted-foreground"> / 100</span></div>
              <div className="mt-4 space-y-3">
                {control.scoreParts.map((p) => <Meter key={p.label} label={p.label} value={p.value} />)}
              </div>
            </div>
            <table className="w-full text-sm">
              <tbody>
                {[
                  ["Sessions within intended duration", control.sessionsWithIntention ? `${control.sessionsWithIntention - control.exceededIntended} of ${control.sessionsWithIntention}` : "no intentions set"],
                  ["Sessions exceeding intended duration", control.exceededIntended],
                  ["Days within daily limit", control.daysWithLimit ? `${fmt(control.dailyLimitPct, 0)}% of ${control.daysWithLimit}` : "no daily limit goal"],
                  ["Commitments broken", control.commitmentsBroken],
                  ["Unplanned sessions", control.sessionsWithPlanAnswer ? `${fmt(control.unintendedPct, 0)}% of ${control.sessionsWithPlanAnswer} answered` : "not answered"],
                  ["Unsuccessful attempts to stop (in sessions)", control.totalStopAttempts],
                  ["Postponed stopping", control.postponedStopping],
                  ["Cancelled plans", control.cancelledPlans],
                  ["Sacrificed sleep", control.sacrificedSleep],
                  ["Postponed study or work", control.postponedStudyWork],
                  ["Average difficulty stopping", fmt(control.avgDifficultyStopping, 1, "/10")],
                ].map(([k, v]) => (
                  <tr key={String(k)} className="border-b last:border-0"><td className="py-1.5 pr-3 text-muted-foreground">{k}</td><td className="py-1.5 text-right tabular">{v}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <HowCalculated>
          <p>Score = average of whichever of these have data: % of sessions within their intended duration; % of consumption days within your daily-limit goal; % of sessions without a broken commitment; % of sessions that were planned.</p>
          <p>Recording a session never lowers the score by itself, and with no sessions there is no score. Abstinence is not rewarded automatically.</p>
        </HowCalculated>
        <div className="mt-6 border-t pt-4">
          <h3 className="mb-3 text-sm font-medium">Save a control snapshot</h3>
          <ControlSnapshotForm />
          {controls.length > 0 && (
            <ul className="mt-4 divide-y text-sm">
              {controls.slice(0, 8).map((c) => (
                <li key={c.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>{formatDate(c.period_start)} – {formatDate(c.period_end)}</span>
                  <span className="text-muted-foreground tabular">score {fmt(c.control_score, 0)} · {c.commitments_broken} broken · {c.unsuccessful_control_attempts} failed attempts</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Section>

      <Section title="Level history" description="Every saved self-assessment is kept, including when scores improve.">
        {history.length === 0 ? (
          <EmptyState title="No saved self-assessments yet" description="Save one when you have a few weeks of data. A weekly rhythm works well." />
        ) : (
          <div className="space-y-2">
            {history.map((h, i) => {
              const prev = history[i + 1];
              const cur = dimensionScoresOf(h);
              const old = prev ? dimensionScoresOf(prev) : null;
              return (
                <details key={h.id} className="rounded-lg border">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-5 gap-y-1 px-3 py-2.5 text-sm">
                    <span className="font-medium">{formatDate(h.assessment_date)}</span>
                    <span>{h.overall_monitoring_level ? `Level ${h.overall_monitoring_level}` : "No level"}</span>
                    <span className="text-muted-foreground">previous: {h.previous_level ?? "—"}</span>
                    <span className="text-muted-foreground">overall {fmt(h.overall_score, 1)}</span>
                    <Change current={h.overall_score == null ? null : Number(h.overall_score)} previous={prev?.overall_score == null ? null : Number(prev.overall_score)} goodWhen="lower" />
                  </summary>
                  <div className="space-y-3 border-t px-3 py-3 text-sm">
                    <p className="text-muted-foreground">{h.level_change_reason}</p>
                    <table className="w-full">
                      <tbody>
                        {DIMENSIONS.map((d) => (
                          <tr key={d.key} className="border-b last:border-0">
                            <td className="py-1 pr-3">{d.label}</td>
                            <td className="py-1 text-right tabular">{fmt(cur[d.key], 1)}</td>
                            <td className="py-1 pl-3 text-right">{old && <Change current={cur[d.key]} previous={old[d.key]} goodWhen={IMPROVEMENT_WHEN_LOWER.includes(d.key) ? "lower" : "neutral"} />}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {h.observations.length > 0 && <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">{h.observations.map((o) => <li key={o}>{o}</li>)}</ul>}
                  </div>
                </details>
              );
            })}
          </div>
        )}
      </Section>

      <Section title="The five monitoring levels">
        <ol className="space-y-3">
          {LEVELS.map((l) => (
            <li key={l.level} className={cn("rounded-lg border p-3 text-sm", savedLevel?.overall_monitoring_level === l.level && "border-primary")}>
              <div className="font-medium">Level {l.level} — {l.name}</div>
              <p className="text-muted-foreground">{l.description}</p>
            </li>
          ))}
        </ol>
      </Section>
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Self-assessment"} />;
}
