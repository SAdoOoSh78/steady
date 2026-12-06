"use client";

// Shared loader for the four questionnaire pages: new assessment, correction (?edit=id),
// "start from my last answers" and assessment templates.

import { z } from "zod";
import { getContext, getDependency, getEmotional, getFunctional, getIdentity, getTemplates } from "@/lib/data";
import { notFound } from "@/lib/nav";
import { PageHeader } from "@/components/page";
import { QuestionnaireForm, type QuestionnaireKind } from "@/components/questionnaire-form";
import type { PageArgs } from "@/components/client-page";

const GETTERS = { emotional: getEmotional, identity: getIdentity, dependency: getDependency, functional: getFunctional } as const;

type Row = { id: string; assessment_date: string; answers_json: unknown; notes?: string | null };

function answersOf(kind: QuestionnaireKind, r: Row): { answers: Record<string, number>; notApplicable: string[] } {
  if (kind === "functional") {
    const a = r.answers_json as { answers: Record<string, number>; notApplicable: string[] };
    return { answers: a.answers ?? {}, notApplicable: a.notApplicable ?? [] };
  }
  return { answers: r.answers_json as Record<string, number>, notApplicable: [] };
}

export function questionnaireLoader(kind: QuestionnaireKind, title: string) {
  return async function load({ searchParams }: PageArgs) {
    const sp = await searchParams;
    const [{ today }, rows, templates] = await Promise.all([getContext(), GETTERS[kind]() as Promise<Row[]>, getTemplates("assessment")]);
    const editId = typeof sp.edit === "string" ? sp.edit : null;
    let edit = null;
    if (editId) {
      if (!z.uuid().safeParse(editId).success) notFound();
      const r = rows.find((x) => x.id === editId);
      if (!r) notFound();
      const a = answersOf(kind, r);
      edit = { id: r.id, date: r.assessment_date, answers: a.answers, notApplicable: a.notApplicable, notes: r.notes ?? null };
    }
    const previous = rows[0] ? answersOf(kind, rows[0]).answers : null;
    return (
      <>
        <PageHeader title={edit ? `Correct: ${title.toLowerCase()}` : title} description="0 = not at all, 10 = completely or extremely. Every answer is stored, so you can see how individual items change." />
        <QuestionnaireForm kind={kind} today={today} edit={edit} previous={previous} templates={templates} />
      </>
    );
  };
}
