"use server";

// Questionnaire assessments, control snapshots and the self-assessment engine.
// Scores are always computed on the server from the submitted answers.

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  getCheckins, getContext, getDependency, getEmotional, getFunctional, getGoals, getIdentity, getSessions, getSeverity,
} from "@/lib/data";
import { addDays } from "@/lib/dates";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { cleanText, controlSnapshotSchema, functionalSchema, questionnaireSchema } from "@/lib/validation";
import { scoreDependency, scoreEmotional, scoreFunctional, scoreIdentity } from "@/lib/analytics/questionnaire-scoring";
import { computeControl } from "@/lib/analytics/control";
import { computeSeverity } from "@/lib/analytics/severity";

function refresh() {
  revalidatePath("/", "layout");
}

type QInput = z.infer<typeof questionnaireSchema>;

async function insert(table: string, row: Record<string, unknown>) {
  const { supabase, today } = await getContext();
  if (typeof row.assessment_date === "string" && row.assessment_date > today) throw new Error("An assessment cannot be dated in the future.");
  const { error } = await supabase.from(table).insert(row);
  if (error) throw new Error(error.message);
  refresh();
}

export async function saveEmotional(input: QInput): Promise<ActionResult<undefined>> {
  try {
    const v = questionnaireSchema.parse(input);
    await insert("st_emotional_assessments", { assessment_date: v.assessment_date, ...scoreEmotional(v.answers), answers_json: v.answers });
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

export async function saveIdentity(input: QInput): Promise<ActionResult<undefined>> {
  try {
    const v = questionnaireSchema.parse(input);
    await insert("st_identity_assessments", { assessment_date: v.assessment_date, ...scoreIdentity(v.answers), answers_json: v.answers });
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

export async function saveDependency(input: QInput): Promise<ActionResult<undefined>> {
  try {
    const v = questionnaireSchema.parse(input);
    await insert("st_dependency_assessments", { assessment_date: v.assessment_date, ...scoreDependency(v.answers), answers_json: v.answers });
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

export async function saveFunctional(input: z.infer<typeof functionalSchema>): Promise<ActionResult<undefined>> {
  try {
    const v = functionalSchema.parse(input);
    const { notApplicable, ...scores } = scoreFunctional(v.answers, v.notApplicable);
    await insert("st_functional_impact", {
      assessment_date: v.assessment_date,
      ...scores,
      answers_json: { answers: v.answers, notApplicable },
      notes: cleanText(v.notes),
    });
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
      commitments_broken: c.commitmentsBroken,
      control_score: c.controlScore,
      answers_json: { components: c, selfRatedDifficulty: v.self_rated_difficulty, notes: cleanText(v.notes) },
    });
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

/** Runs the self-assessment engine and stores the result. History is never overwritten. */
export async function runSelfAssessment(): Promise<ActionResult<{ level: number | null; reason: string }>> {
  try {
    const { supabase, settings, today } = await getContext();
    const from = addDays(today, -Math.max(settings.assessmentWindowDays, 90));
    const [sessions, checkins, emotional, identity, dependency, functional, goals, previous] = await Promise.all([
      getSessions({ from }), getCheckins({ from }), getEmotional(), getIdentity(), getDependency(), getFunctional(), getGoals(), getSeverity(),
    ]);
    const r = computeSeverity({ sessions, checkins, emotional, identity, dependency, functional, goals, previous, settings, today });
    const { error } = await supabase.from("st_severity_assessments").insert({
      assessment_date: today,
      window_start: r.windowStart,
      window_end: r.windowEnd,
      ...r.scores,
      overall_score: r.overallScore,
      overall_monitoring_level: r.level,
      previous_level: r.previousLevel,
      level_change_reason: r.reason,
      observations: r.observations,
      answers_json: { dimensions: r.dimensions, computedLevel: r.computedLevel, sufficiency: r.sufficiency, settings },
    });
    if (error) throw new Error(error.message);
    refresh();
    return ok({ level: r.level, reason: r.reason });
  } catch (e) {
    return fail(e);
  }
}
