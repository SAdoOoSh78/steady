"use client";

import { ClientPage } from "@/components/client-page";
import { getContext } from "@/lib/data";
import { utcToLocalDateTime } from "@/lib/dates";
import { PageHeader } from "@/components/page";
import { ThoughtForm } from "../../forms";

async function load() {
  const { tz } = await getContext();
  return (
    <>
      <PageHeader title="Log an intrusive thought" />
      <ThoughtForm id={null} tz={tz} initial={{
        occurred_at_local: utcToLocalDateTime(new Date().toISOString(), tz), intensity: null as unknown as number, frequency: null, duration_minutes: null,
        context: null, concentration_interference: null, redirection_difficulty: null, led_to_urge: false, notes: null,
      }} />
    </>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Log thought"} />;
}
