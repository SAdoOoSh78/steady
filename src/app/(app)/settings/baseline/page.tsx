import type { Metadata } from "next";
import { getBaseline } from "@/lib/data";
import { Notice, PageHeader, Section } from "@/components/page";
import { BaselineEditor } from "./baseline-client";

export const metadata: Metadata = { title: "Historical baseline" };

const TITLES = { measurement: "Reported measurements", observation: "Historical observations", attempt: "Previous attempts at control" } as const;

export default async function BaselinePage() {
  const items = await getBaseline();
  return (
    <div className="space-y-6">
      <PageHeader title="Historical baseline" description="What you reported about an earlier period. Edit freely." />
      <Notice>These are historical, self-reported values. They are never treated as current measurements and never used in any score, chart or monitoring level.</Notice>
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
