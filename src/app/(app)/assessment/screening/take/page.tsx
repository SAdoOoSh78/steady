"use client";

import { ClientPage, type PageArgs } from "@/components/client-page";
import { getContext, getScreenings } from "@/lib/data";
import { INSTRUMENTS, type ValidatedKey } from "@/lib/instruments";
import { notFound } from "@/lib/nav";
import { LinkButton, PageHeader } from "@/components/page";
import { ValidatedForm } from "../forms";

async function load({ searchParams }: PageArgs) {
  const sp = await searchParams;
  const key = String(sp.i ?? "") as ValidatedKey;
  const inst = INSTRUMENTS[key];
  if (!inst) notFound();
  const [{ today }, { rows }] = await Promise.all([getContext(), getScreenings()]);
  const existing = typeof sp.id === "string" ? rows.find((r) => r.id === sp.id && r.instrument === key) ?? null : null;
  if (typeof sp.id === "string" && !existing) notFound();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader eyebrow={`Validated screening · ${inst.short}`} title={existing ? `Edit ${inst.short} answers` : inst.name}
        description={`${inst.items.length} items · about ${inst.minutes} minute${inst.minutes === 1 ? "" : "s"} · answer for the past six months. There are no right answers; answer as things actually were.`}
        actions={<LinkButton href="/assessment/screening" variant="ghost" size="sm">Back</LinkButton>} />
      <ValidatedForm key={existing?.id ?? key} instrument={key} today={today} existing={existing} />
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title="Screening questionnaire" />;
}
