import type { Metadata } from "next";
import { getContext } from "@/lib/data";
import { utcToLocalDateTime } from "@/lib/dates";
import { PageHeader } from "@/components/page";
import { ThoughtForm } from "../../forms";

export const metadata: Metadata = { title: "Log thought" };

export default async function NewThoughtPage() {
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
