"use client";

import { ClientPage, type PageArgs } from "@/components/client-page";
import { z } from "zod";
import { getActivity, getContext, getPreferences, getTemplates } from "@/lib/data";
import { formatMinutes, isISODate } from "@/lib/dates";
import { toWall } from "@/lib/planner/recurrence";
import { PageHeader } from "@/components/page";
import { SessionForm } from "../session-form";

async function load({ searchParams }: PageArgs) {
  const sp = await searchParams;
  const { today, tz } = await getContext();
  const [prefs, templates] = await Promise.all([getPreferences(), getTemplates("session")]);
  const activityId = typeof sp.activity === "string" && z.uuid().safeParse(sp.activity).success ? sp.activity : null;
  const planned = activityId ? await getActivity(activityId) : null;
  const d = sp.date;
  const startWall = planned ? toWall(planned.start_datetime, tz) : null;
  return (
    <>
      <PageHeader title="Record a session" description="Only the essentials are required. After saving you will be asked a short post-session questionnaire." />
      <SessionForm
        id={null}
        templates={templates}
        activityId={planned && !planned.related_session_id ? planned.id : null}
        plannedNote={planned ? `Recording your planned block (${startWall!.slice(11, 16)}, intended ${formatMinutes(planned.planned_duration)}${planned.max_duration ? `, maximum ${formatMinutes(planned.max_duration)}` : ""}). Enter the times as they actually happened; the difference is recorded, never adjusted.` : undefined}
        timezoneNote={`Times are in your timezone (${tz}). You can record several sessions on the same day.`}
        initial={{
          session_date: startWall ? startWall.slice(0, 10) : isISODate(d) ? d : today,
          start_time: startWall ? startWall.slice(11, 16) : "", end_time: "",
          session_type: "orgasm", masturbation: true, orgasm: true,
          orgasm_count: null, urge_before: null, arousal_before: null,
          intended_duration: planned ? planned.planned_duration : prefs.default_intended_minutes ?? null,
          max_duration: planned ? planned.max_duration : prefs.default_max_minutes ?? null,
          difficulty_stopping: null, lost_track_of_time: false, motivations: [], motivation_other: null, planned: planned ? true : null, stop_attempts: 0,
          postponed_stopping: false, cancelled_plans: false, sacrificed_sleep: false, postponed_study_work: false,
          broke_commitment: false, limit_reflection: null, notes: null,
        }}
      />
    </>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Record session"} />;
}
