"use client";

import { ClientPage } from "@/components/client-page";
import { questionnaireLoader } from "@/components/questionnaire-page";

const load = questionnaireLoader("functional", "Functional impact assessment");

export default function Page() {
  return <ClientPage load={load} title={"Functional impact assessment"} />;
}
