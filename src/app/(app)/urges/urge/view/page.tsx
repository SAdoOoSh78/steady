"use client";

import { ClientPage, type PageArgs } from "@/components/client-page";
import { notFound } from "@/lib/nav";
import { z } from "zod";
import { getContext, getUser } from "@/lib/data";
import { utcToLocalDateTime } from "@/lib/dates";
import { deleteRecord } from "@/app/actions/records";
import type { UrgeEvent } from "@/lib/types";
import { DeleteButton } from "@/components/delete-button";
import { PageHeader } from "@/components/page";
import { UrgeForm } from "../../forms";

async function load({ params }: PageArgs) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [{ tz }, { supabase }] = await Promise.all([getContext(), getUser()]);
  const { data } = await supabase.from("st_urge_events").select("*").eq("id", id).maybeSingle();
  const u = data as UrgeEvent | null;
  if (!u) notFound();
  return (
    <>
      <PageHeader title="Edit urge" actions={<DeleteButton action={deleteRecord.bind(null, "urge", id)} redirectTo="/urges" what="this urge" />} />
      <UrgeForm id={id} tz={tz} initial={{
        occurred_at_local: utcToLocalDateTime(u.occurred_at, tz), intensity: u.intensity, duration_minutes: u.duration_minutes,
        trigger_categories: u.trigger_categories, trigger_other: u.trigger_other, emotional_state: u.emotional_state,
        resulted_in_consumption: u.resulted_in_consumption, resisted: u.resisted, redirected_attention: u.redirected_attention, notes: u.notes,
      }} />
    </>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Edit urge"} />;
}
