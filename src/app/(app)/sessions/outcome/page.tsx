"use client";

import { ClientPage, type PageArgs } from "@/components/client-page";
import { notFound } from "@/lib/nav";
import { z } from "zod";
import { getSession } from "@/lib/data";
import { formatDate, formatMinutes, shortTime } from "@/lib/dates";
import { SESSION_TYPE_LABEL } from "@/lib/domain";
import { PageHeader } from "@/components/page";
import { OutcomeForm } from "./outcome-form";

async function load({ params }: PageArgs) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const s = await getSession(id);
  if (!s) notFound();
  const o = s.outcome;
  return (
    <>
      <PageHeader
        title="Post-session questionnaire"
        description={`${SESSION_TYPE_LABEL[s.session_type]} session · ${formatDate(s.session_date)} · ${shortTime(s.start_time)}–${shortTime(s.end_time)} (${formatMinutes(s.duration_minutes)})`}
      />
      <OutcomeForm
        sessionId={id}
        type={s.session_type}
        initial={{
          satisfaction: o?.satisfaction ?? (null as unknown as number), sexual_fulfilment: o?.sexual_fulfilment ?? (null as unknown as number),
          emotional_comfort: o?.emotional_comfort ?? (null as unknown as number), emptiness: o?.emptiness ?? (null as unknown as number),
          loneliness: o?.loneliness ?? (null as unknown as number), guilt: o?.guilt ?? (null as unknown as number),
          desire_to_return: o?.desire_to_return ?? (null as unknown as number), desire_to_continue: o?.desire_to_continue ?? (null as unknown as number),
          relaxation: o?.relaxation ?? null, sexual_incompleteness: o?.sexual_incompleteness ?? null,
          missing_fantasy_world: o?.missing_fantasy_world ?? null, want_more_stimulation: o?.want_more_stimulation ?? null,
        }}
      />
    </>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Post-session questionnaire"} />;
}
