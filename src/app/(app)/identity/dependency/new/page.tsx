"use client";

import { ClientPage } from "@/components/client-page";
import { getContext } from "@/lib/data";
import { PageHeader } from "@/components/page";
import { QuestionnaireForm } from "@/components/questionnaire-form";

async function load() {
  const { today } = await getContext();
  return (
    <>
      <PageHeader title="Dependency and reliance assessment" description="0 = not at all, 10 = completely or extremely. Every answer is stored, so you can see how individual items change." />
      <QuestionnaireForm kind="dependency" today={today} />
    </>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Dependency and reliance assessment"} />;
}
