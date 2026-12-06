// Validated screening questionnaires, results completed elsewhere and professional
// assessments. Scores are always recomputed here from the answers with the
// published rules, never trusted from the form.

import { z } from "zod";
import { refreshData } from "@/lib/refresh";
import { getUser } from "@/lib/data";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { EXTERNAL_INSTRUMENTS, INSTRUMENTS, scoreExternal, scoreInstrument } from "@/lib/instruments";
import {
  externalScreeningSchema, professionalSchema, validatedScreeningSchema,
  type ExternalScreeningInput, type ProfessionalInput, type ValidatedScreeningInput,
} from "@/lib/validation";

const uuid = z.uuid();

async function upsert(id: string | null, row: Record<string, unknown>): Promise<string> {
  const { supabase } = await getUser();
  const res = id
    ? await supabase.from("st_screenings").update(row).eq("id", uuid.parse(id)).select("id").single()
    : await supabase.from("st_screenings").insert(row).select("id").single();
  if (res.error) {
    if (/st_screenings|schema cache/i.test(res.error.message)) throw new Error("The screening table does not exist yet. Apply the database migration 20261207000100_screening_and_assessment_v3.sql first.");
    throw new Error(res.error.message);
  }
  refreshData();
  return res.data.id as string;
}

export async function saveValidatedScreening(id: string | null, input: ValidatedScreeningInput): Promise<ActionResult<{ id: string; total: number; positive: boolean }>> {
  try {
    const v = validatedScreeningSchema.parse(input);
    const inst = INSTRUMENTS[v.instrument];
    const answers = Object.fromEntries(inst.items.map((i) => [i.id, v.answers[i.id]]));
    const score = scoreInstrument(inst, answers);
    if (!score.complete || score.total == null) throw new Error(`Answer all ${inst.items.length} items — the published scoring does not allow missing answers.`);
    const newId = await upsert(id, {
      kind: "validated",
      instrument: inst.key,
      instrument_version: inst.version,
      completed_on: v.completed_on,
      answers,
      total: score.total,
      subscales: Object.fromEntries(score.factors.map((f) => [f.key, f.sum])),
      cutoff: inst.cutoff,
      positive: score.positive,
      interpretation: score.interpretation,
      notes: v.notes,
    });
    return ok({ id: newId, total: score.total, positive: !!score.positive });
  } catch (e) {
    return fail(e);
  }
}

export async function saveExternalScreening(id: string | null, input: ExternalScreeningInput): Promise<ActionResult<{ id: string }>> {
  try {
    const v = externalScreeningSchema.parse(input);
    const inst = EXTERNAL_INSTRUMENTS[v.instrument];
    const r = scoreExternal(v.instrument, v.total, v.cutoff);
    if (r.problem) throw new Error(r.problem);
    const newId = await upsert(id, {
      kind: "external",
      instrument: v.instrument === "other" ? v.name : inst.key,
      instrument_version: v.instrument === "other" ? "" : inst.short,
      completed_on: v.completed_on,
      answers: {},
      total: v.total,
      subscales: {},
      cutoff: inst.cutoff ?? v.cutoff,
      positive: r.positive,
      interpretation: r.interpretation,
      notes: [v.source && `Source: ${v.source}`, v.notes].filter(Boolean).join("\n"),
    });
    return ok({ id: newId });
  } catch (e) {
    return fail(e);
  }
}

export async function saveProfessional(id: string | null, input: ProfessionalInput): Promise<ActionResult<{ id: string }>> {
  try {
    const v = professionalSchema.parse(input);
    const newId = await upsert(id, {
      kind: "professional",
      instrument: "professional",
      completed_on: v.completed_on,
      professional_role: v.professional_role,
      outcome: v.outcome,
      diagnosis: v.diagnosis || null,
      positive: null,
      total: null,
      interpretation: "",
      notes: v.notes,
    });
    return ok({ id: newId });
  } catch (e) {
    return fail(e);
  }
}

export async function deleteScreening(id: string): Promise<ActionResult<undefined>> {
  try {
    const { supabase } = await getUser();
    const { error } = await supabase.from("st_screenings").delete().eq("id", uuid.parse(id));
    if (error) throw new Error(error.message);
    refreshData();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}
