"use client";

import { ClientPage, type PageArgs } from "@/components/client-page";
import { getContext, getScreenings } from "@/lib/data";
import { notFound } from "@/lib/nav";
import { DeleteButton } from "@/components/delete-button";
import { deleteScreening } from "@/app/actions/screening";
import { LinkButton, PageHeader, Section } from "@/components/page";
import { ExternalForm, ProfessionalForm } from "../forms";

async function load({ searchParams }: PageArgs) {
  const sp = await searchParams;
  const kind = sp.kind === "professional" ? "professional" : "external";
  const [{ today }, { rows }] = await Promise.all([getContext(), getScreenings()]);
  const existing = typeof sp.id === "string" ? rows.find((r) => r.id === sp.id && r.kind === kind) ?? null : null;
  if (typeof sp.id === "string" && !existing) notFound();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader eyebrow={kind === "professional" ? "Professional assessment" : "Validated screening"}
        title={kind === "professional" ? (existing ? "Edit professional assessment" : "Record a professional assessment") : (existing ? "Edit result" : "Enter a result completed elsewhere")}
        description={kind === "professional"
          ? "Record what a qualified professional concluded. Only they can diagnose; this simply keeps their conclusion next to your own records."
          : "For recognised questionnaires completed outside the app. The cut-off is applied exactly as published."}
        actions={<LinkButton href="/assessment/screening" variant="ghost" size="sm">Back</LinkButton>} />
      <Section title={kind === "professional" ? "Assessment" : "Result"} actions={existing ? <DeleteButton action={deleteScreening.bind(null, existing.id)} redirectTo="/assessment/screening" what="this record" /> : undefined}>
        {kind === "professional" ? <ProfessionalForm today={today} existing={existing} /> : <ExternalForm today={today} existing={existing} />}
      </Section>
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title="Record a result" />;
}
