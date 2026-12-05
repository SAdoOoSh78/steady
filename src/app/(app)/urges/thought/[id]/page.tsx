import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getContext, getUser } from "@/lib/data";
import { utcToLocalDateTime } from "@/lib/dates";
import { deleteRecord } from "@/app/actions/records";
import type { IntrusiveThought } from "@/lib/types";
import { DeleteButton } from "@/components/delete-button";
import { PageHeader } from "@/components/page";
import { ThoughtForm } from "../../forms";

export const metadata: Metadata = { title: "Edit thought" };

export default async function EditThoughtPage({ params }: PageProps<"/urges/thought/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [{ tz }, { supabase }] = await Promise.all([getContext(), getUser()]);
  const { data } = await supabase.from("st_intrusive_thoughts").select("*").eq("id", id).maybeSingle();
  const t = data as IntrusiveThought | null;
  if (!t) notFound();
  return (
    <>
      <PageHeader title="Edit thought record" actions={<DeleteButton action={deleteRecord.bind(null, "thought", id)} redirectTo="/urges?tab=thoughts" what="this record" />} />
      <ThoughtForm id={id} tz={tz} initial={{
        occurred_at_local: utcToLocalDateTime(t.occurred_at, tz), intensity: t.intensity, frequency: t.frequency, duration_minutes: t.duration_minutes,
        context: t.context, concentration_interference: t.concentration_interference, redirection_difficulty: t.redirection_difficulty, led_to_urge: t.led_to_urge, notes: t.notes,
      }} />
    </>
  );
}
