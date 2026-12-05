"use client";

import { ClientPage } from "@/components/client-page";
import { getContext } from "@/lib/data";
import { utcToLocalDateTime } from "@/lib/dates";
import { PageHeader } from "@/components/page";
import { UrgeForm } from "../../forms";

async function load() {
  const { tz } = await getContext();
  return (
    <>
      <PageHeader title="Log an urge" description="Urges outside sessions, whether or not they led to consumption." />
      <UrgeForm id={null} tz={tz} initial={{
        occurred_at_local: utcToLocalDateTime(new Date().toISOString(), tz), intensity: null as unknown as number, duration_minutes: null,
        trigger_categories: [], trigger_other: null, emotional_state: null, resulted_in_consumption: false, resisted: false, redirected_attention: false, notes: null,
      }} />
    </>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Log urge"} />;
}
