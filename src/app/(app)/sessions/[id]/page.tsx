import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getContext, getSession } from "@/lib/data";
import { deleteSession } from "@/app/actions/records";
import { LinkButton, PageHeader } from "@/components/page";
import { DeleteButton } from "@/components/delete-button";
import { SessionForm } from "../session-form";

export const metadata: Metadata = { title: "Edit session" };

export default async function EditSessionPage({ params }: PageProps<"/sessions/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [{ tz }, s] = await Promise.all([getContext(), getSession(id)]);
  if (!s) notFound();
  return (
    <>
      <PageHeader
        title="Edit session"
        actions={
          <>
            <LinkButton href={`/sessions/${id}/outcome`} variant="outline" size="sm">{s.outcome ? "Edit questionnaire" : "Complete questionnaire"}</LinkButton>
            <DeleteButton action={deleteSession.bind(null, id)} redirectTo="/sessions" what="this session" />
          </>
        }
      />
      <SessionForm
        id={id}
        timezoneNote={`Times are in your timezone (${tz}).`}
        initial={{
          session_date: s.session_date, start_time: s.start_time.slice(0, 5), end_time: s.end_time.slice(0, 5), session_type: s.session_type,
          masturbation: s.masturbation, orgasm: s.orgasm, orgasm_count: s.orgasm_count, urge_before: s.urge_before, arousal_before: s.arousal_before,
          intended_duration: s.intended_duration, difficulty_stopping: s.difficulty_stopping, lost_track_of_time: s.lost_track_of_time,
          motivations: s.motivations, motivation_other: s.motivation_other, planned: s.planned, stop_attempts: s.stop_attempts,
          postponed_stopping: s.postponed_stopping, cancelled_plans: s.cancelled_plans, sacrificed_sleep: s.sacrificed_sleep,
          postponed_study_work: s.postponed_study_work, broke_commitment: s.broke_commitment, notes: s.notes,
        }}
      />
    </>
  );
}
