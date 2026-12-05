"use client";

import { ClientPage, type PageArgs } from "@/components/client-page";
import { getCheckins, getContext, getEarliestDate, getSessions } from "@/lib/data";
import { formatMinutes, parseRange, rangeBounds } from "@/lib/dates";
import { compareSessionTypes } from "@/lib/analytics/comparison";
import { mean, MIN_GROUP_SIZE, round } from "@/lib/analytics/stats";
import { SERIES } from "@/lib/domain";
import { TimeChart } from "@/components/charts";
import { HowCalculated, Notice, PageHeader, RangeTabs, Section } from "@/components/page";

const ITEMS: { key: string; label: string }[] = [
  { key: "satisfaction", label: "Satisfaction" },
  { key: "sexual_fulfilment", label: "Sexual fulfilment" },
  { key: "emotional_comfort", label: "Emotional comfort" },
  { key: "relaxation", label: "Relaxation" },
  { key: "emptiness", label: "Emptiness" },
  { key: "loneliness", label: "Loneliness" },
  { key: "guilt", label: "Guilt or frustration" },
  { key: "desire_to_return", label: "Desire to return" },
  { key: "desire_to_continue", label: "Desire to continue" },
  { key: "sexual_incompleteness", label: "Sexual incompleteness" },
  { key: "missing_fantasy_world", label: "Missing the fantasy world" },
  { key: "want_more_stimulation", label: "Wanting more" },
];

async function load({ searchParams }: PageArgs) {
  const { today } = await getContext();
  const range = parseRange((await searchParams).range, "all");
  const earliest = await getEarliestDate();
  const { start, end } = rangeBounds(range, today, earliest);
  const [sessions, checkins] = await Promise.all([getSessions({ from: start, to: end }), getCheckins()]);
  const rows = compareSessionTypes(sessions, checkins);
  const orgasm = sessions.filter((s) => s.session_type === "orgasm");
  const goon = sessions.filter((s) => s.session_type === "gooning");

  const outcomeData = ITEMS.map((it) => {
    const get = (s: (typeof sessions)[number]) => (s.outcome ? (s.outcome as unknown as Record<string, number | null>)[it.key] : null);
    return { label: it.label, orgasm: round(mean(orgasm.map(get)), 1), gooning: round(mean(goon.map(get)), 1) };
  });

  const unit = (u: string, v: number | null) => (v == null ? "—" : u === "min" ? formatMinutes(v) : u === "h" ? `${v.toFixed(1)}h` : `${v.toFixed(1)}`);

  return (
    <div className="space-y-6">
      <PageHeader title="Orgasm vs gooning" description="How the two session types differ in your records. Neither type is assumed to be better or worse." />
      <RangeTabs current={range} basePath="/sessions/analysis" />
      {(orgasm.length < MIN_GROUP_SIZE || goon.length < MIN_GROUP_SIZE) && (
        <Notice tone="warning">
          Differences are only marked as notable once there are at least {MIN_GROUP_SIZE} sessions of each type with that measurement. Currently: {orgasm.length} orgasm and {goon.length} gooning sessions in this period.
        </Notice>
      )}

      <Section title="Comparison" description={`${orgasm.length} orgasm sessions · ${goon.length} gooning sessions`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Measure</th>
                <th className="py-2 pr-3 text-right font-medium">Orgasm</th>
                <th className="py-2 pr-3 text-right font-medium">Gooning</th>
                <th className="py-2 pr-3 text-right font-medium">n</th>
                <th className="py-2 font-medium">Finding</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-b last:border-0">
                  <td className="py-2 pr-3">{r.label}</td>
                  <td className="py-2 pr-3 text-right tabular">{unit(r.unit, r.result.meanA)}</td>
                  <td className="py-2 pr-3 text-right tabular">{unit(r.unit, r.result.meanB)}</td>
                  <td className="py-2 pr-3 text-right text-xs text-muted-foreground tabular">{r.result.nA} / {r.result.nB}</td>
                  <td className="py-2 text-xs">
                    {r.result.meaningful ? (
                      <span>Notable difference (effect size {r.result.effectSize?.toFixed(2)}, p = {r.result.pValue?.toFixed(3)})</span>
                    ) : (
                      <span className="text-muted-foreground">{r.result.nA < MIN_GROUP_SIZE || r.result.nB < MIN_GROUP_SIZE ? "Not enough data" : "No notable difference"}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <HowCalculated>
          <p>Each row compares the average for orgasm sessions with the average for gooning sessions (sessions of type &quot;other&quot; are excluded).</p>
          <p>A difference is called <em>notable</em> only when both groups have at least {MIN_GROUP_SIZE} values, Welch&apos;s t-test gives p &lt; 0.05 and the effect size (Cohen&apos;s d) is at least 0.5. This describes your records; it does not show that one type causes anything.</p>
          <p>&quot;Sleep the following night&quot; uses the check-in of the next day (a check-in records the night before it), and only days with a single session type.</p>
        </HowCalculated>
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <TimeChart
          title="Post-session ratings"
          description="Average rating after each type (0–10). Relaxation is only asked after orgasm sessions; the last three only after gooning sessions."
          data={outcomeData}
          series={[{ key: "orgasm", label: "Orgasm", color: SERIES[1] }, { key: "gooning", label: "Gooning", color: SERIES[2] }]}
          kind="bar" yMax={10} height={300} xLabel="Rating"
        />
        <TimeChart
          title="Before and during"
          data={rows.filter((r) => ["urge_before", "difficulty_stopping"].includes(r.key)).map((r) => ({ label: r.label, orgasm: round(r.result.meanA, 1), gooning: round(r.result.meanB, 1) }))}
          series={[{ key: "orgasm", label: "Orgasm", color: SERIES[1] }, { key: "gooning", label: "Gooning", color: SERIES[2] }]}
          kind="bar" yMax={10} xLabel="Measure"
        />
      </div>
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Orgasm vs gooning"} />;
}
