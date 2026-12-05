import type { Metadata } from "next";
import { getContext } from "@/lib/data";
import { PageHeader } from "@/components/page";
import { QuestionnaireForm } from "@/components/questionnaire-form";

export const metadata: Metadata = { title: "Dependency and reliance assessment" };

export default async function Page() {
  const { today } = await getContext();
  return (
    <>
      <PageHeader title="Dependency and reliance assessment" description="0 = not at all, 10 = completely or extremely. Every answer is stored, so you can see how individual items change." />
      <QuestionnaireForm kind="dependency" today={today} />
    </>
  );
}
