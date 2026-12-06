"use client";

import { ClientPage } from "@/components/client-page";
import { getBaseline } from "@/lib/data";
import { Notice, PageHeader, Section } from "@/components/page";
import { BaselineEditor } from "./baseline-client";

const TITLES = { measurement: "Reported measurements", observation: "Historical observations", attempt: "Previous attempts at control" } as const;

async function load() {
  const items = await getBaseline();
  return (
    <div className="space-y-6">
      <PageHeader title="Historical baseline" description="What you reported about an earlier period. Edit freely." />
      <Notice>These are historical, self-reported values. They are never treated as current measurements and never used in any score, chart or estimated assessment.</Notice>
      {(Object.keys(TITLES) as (keyof typeof TITLES)[]).map((c) => (
        <Section key={c} title={TITLES[c]}>
          <div className="divide-y">
            {items.filter((i) => i.category === c).map((i) => <BaselineEditor key={i.id} item={i} />)}
          </div>
        </Section>
      ))}
      <Section title="Add an item"><BaselineEditor /></Section>
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Historical baseline"} />;
}
