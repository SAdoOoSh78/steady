// Questionnaire assessments, control snapshots and the self-assessment engine.
// Scores are always computed on the server from the submitted answers.

import { refreshData } from "@/lib/refresh";
import { z } from "zod";
import {
  getActivities, getCategories, getCheckins, getContext, getControlAssessments, getDependency, getEmotional, getFunctional, getGoals,
  getIdentity, getPreferences, getScreenings, getSessions, getSeverity, getThoughts, getUrges,
} from "@/lib/data";
import { fromWall } from "@/lib/planner/recurrence";
import { summariseRoutine } from "@/lib/planner/summary";
import { addDays } from "@/lib/dates";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { cleanText, controlSnapshotSchema, functionalSchema, questionnaireSchema } from "@/lib/validation";
import { scoreDependency, scoreEmotional, scoreFunctional, scoreIdentity } from "@/lib/analytics/questionnaire-scoring";
import { computeControl } from "@/lib/analytics/control";
import { computeSeverity } from "@/lib/analytics/severity";
import { QUESTIONNAIRE_VERSION } from "@/lib/questionnaires";

function refresh() {
  refreshData();
}

type QInput = z.infer<typeof questionnaireSchema>;

/** Inserts a new assessment, or corrects an existing one when `editId` is given (scores are recomputed). */
async function insert(table: string, row: Record<string, unknown>, editId?: string | null) {
  const { supabase, today } = await getContext();
  if (typeof row.assessment_date === "string" && row.assessment_date > today) throw new Error("An assessment cannot be dated in the future.");
  const { error } = editId
    ? await supabase.from(table).update(row).eq("id", z.uuid().parse(editId))
    : await supabase.from(table).insert(row);
  if (error) throw new Error(error.message);
  refresh();
}

export async function saveEmotional(input: QInput, editId?: string | null): Promise<ActionResult<undefined>> {
  try {
    const v = questionnaireSchema.parse(input);
    await insert("st_emotional_assessments", { assessment_date: v.assessment_date, ...scoreEmotional(v.answers), answers_json: v.answers }, editId);
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

export async function saveIdentity(input: QInput, editId?: string | null): Promise<ActionResult<undefined>> {
  try {
    const v = questionnaireSchema.parse(input);
    await insert("st_identity_assessments", { assessment_date: v.assessment_date, ...scoreIdentity(v.answers), answers_json: v.answers }, editId);
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

export async function saveDependency(input: QInput, editId?: string | null): Promise<ActionResult<undefined>> {
  try {
    const v = questionnaireSchema.parse(input);
    await insert("st_dependency_assessments", { assessment_date: v.assessment_date, ...scoreDependency(v.answers), answers_json: v.answers }, editId);
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

export async function saveFunctional(input: z.infer<typeof functionalSchema>, editId?: string | null): Promise<ActionResult<undefined>> {
  try {
    const v = functionalSchema.parse(input);
    const { notApplicable, ...scores } = scoreFunctional(v.answers, v.notApplicable);
    await insert("st_functional_impact", {
      assessment_date: v.assessment_date,
      ...scores,
      answers_json: { answers: v.answers, notApplicable, version: QUESTIONNAIRE_VERSION.functional },
      notes: cleanText(v.notes),
      formula_version: "functional-v2",
    }, editId);
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

/** Stores a snapshot of the personal control score for a period, with self-reported extras. */
export async function saveControlSnapshot(input: z.infer<typeof controlSnapshotSchema>): Promise<ActionResult<undefined>> {
  try {
    const v = controlSnapshotSchema.parse(input);
    const { today } = await getContext();
    const start = addDays(today, -(v.period_days - 1));
    const [sessions, goals] = await Promise.all([getSessions({ from: start, to: today }), getGoals()]);
    const c = computeControl(sessions, goals, start, today);
    await insert("st_control_assessments", {
      assessment_date: today,
      period_start: start,
      period_end: today,
      intended_duration_adherence: c.withinIntendedPct,
      difficulty_stopping: c.avgDifficultyStopping,
      unsuccessful_control_attempts: v.unsuccessful_control_attempts,
      reduction_attempts: v.reduction_attempts,
      returned_after_attempt: Math.min(v.returned_after_attempt, v.reduction_attempts),
      commitments_broken: c.commitmentsBroken,
      formula_version: "control-v1",
      control_score: c.controlScore,
      answers_json: { components: c, selfRatedDifficulty: v.self_rated_difficulty, notes: cleanText(v.notes) },
    });
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

/** Runs the estimated-assessment engine and stores the result. History is never overwritten. */
export async function runSelfAssessment(): Promise<ActionResult<{ level: number | null; reason: string }>> {
  try {
    const { supabase } = await getContext();
    const r = await previewSeverity();
    const { error } = await supabase.from("st_severity_assessments").insert({
      assessment_date: r.windowEnd,
      window_start: r.windowStart,
      window_end: r.windowEnd,
      // v1 columns, kept filled where the meaning is unchanged
      consumption_intensity: r.scores.consumption_intensity,
      loss_of_control: r.scores.loss_of_control,
      sexual_preoccupation: r.scores.sexual_preoccupation,
      emotional_attachment: r.scores.emotional_attachment,
      identity_attachment: r.scores.identity_attachment,
      psychological_reliance: r.scores.psychological_reliance,
      disengagement_difficulty: r.scores.difficulty_stopping,
      functional_impairment: r.scores.functional_impairment,
      overall_score: r.overallScore,
      overall_monitoring_level: r.level,
      previous_level: r.previousLevel,
      level_change_reason: r.reason,
      observations: r.observations,
      formula_version: r.formulaVersion,
      dimension_scores: r.scores,
      category: r.category,
      confidence: r.confidence.level,
      confidence_score: r.confidence.score,
      report_json: r.report,
      answers_json: { dimensions: r.dimensions, domains: r.domains, computedLevel: r.computedLevel, sufficiency: r.sufficiency, confidence: r.confidence },
    });
    if (error) throw new Error(error.message);
    refresh();
    return ok({ level: r.level, reason: r.reason });
  } catch (e) {
    return fail(e);
  }
}

/** Computes the estimate without saving it (used by the page preview and by the save action). */
export async function previewSeverity() {
  const { settings, today, tz } = await getContext();
  const from = addDays(today, -Math.max(settings.assessmentWindowDays, 90));
  const [sessions, checkins, urges, thoughts, emotional, identity, dependency, functional, controls, goals, previous, prefs, categories, activities, screenings] = await Promise.all([
    getSessions({ from }), getCheckins({ from }), getUrges(), getThoughts(), getEmotional(), getIdentity(), getDependency(), getFunctional(),
    getControlAssessments(), getGoals(), getSeverity(), getPreferences(), getCategories(),
    getActivities({ fromIso: fromWall(`${addDays(today, -(settings.assessmentWindowDays - 1))}T00:00`, tz), toIso: fromWall(`${addDays(today, 1)}T00:00`, tz) }),
    getScreenings(),
  ]);
  const windowStart = addDays(today, -(settings.assessmentWindowDays - 1));
  const sched = summariseRoutine({ activities, categories, sessions, checkins, prefs, tz, now: new Date().toISOString() }, windowStart, today);
  return computeSeverity({
    sessions, checkins, urges, thoughts, emotional, identity, dependency, functional, controls, goals, previous, settings, today, tz,
    goalMode: prefs.goal_mode,
    minSleepMinutes: prefs.min_sleep_minutes,
    schedule: { adherence: sched.adherence, baseMinutes: sched.adherenceBaseMinutes, displacedMinutes: sched.displacedMinutes },
    screenings: screenings.rows,
  });
}
