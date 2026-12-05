"use client";

import { ClientPage, type PageArgs } from "@/components/client-page";
import { getContext } from "@/lib/data";
import { isISODate } from "@/lib/dates";
import { PageHeader } from "@/components/page";
import { SessionForm } from "../session-form";

async function load({ searchParams }: PageArgs) {
  const { today, tz } = await getContext();
  const d = (await searchParams).date;
  return (
    <>
      <PageHeader title="Record a session" description="Every field except date, times and type is optional. After saving you will be asked a short post-session questionnaire." />
      <SessionForm
        id={null}
        timezoneNote={`Times are in your timezone (${tz}). You can record several sessions on the same day.`}
        initial={{
          session_date: isISODate(d) ? d : today, start_time: "", end_time: "", session_type: "orgasm", masturbation: true, orgasm: true,
          orgasm_count: null, urge_before: null, arousal_before: null, intended_duration: null, difficulty_stopping: null,
          lost_track_of_time: false, motivations: [], motivation_other: null, planned: null, stop_attempts: 0,
          postponed_stopping: false, cancelled_plans: false, sacrificed_sleep: false, postponed_study_work: false,
          broke_commitment: false, notes: null,
        }}
      />
    </>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Record session"} />;
}
