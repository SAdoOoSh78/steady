"use client";

import { ClientPage } from "@/components/client-page";
import { getContext } from "@/lib/data";
import { PageHeader } from "@/components/page";
import { QuestionnaireForm } from "@/components/questionnaire-form";

async function load() {
  const { today } = await getContext();
  return (
    <>
      <PageHeader title="Identity attachment assessment" description="0 = not at all, 10 = completely or extremely. Every answer is stored, so you can see how individual items change." />
      <QuestionnaireForm kind="identity" today={today} />
    </>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Identity attachment assessment"} />;
}
