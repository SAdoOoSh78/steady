"use client";

import { ClientPage } from "@/components/client-page";
import { questionnaireLoader } from "@/components/questionnaire-page";

const load = questionnaireLoader("emotional", "Emotional attachment assessment");

export default function Page() {
  return <ClientPage load={load} title={"Emotional attachment assessment"} />;
}
