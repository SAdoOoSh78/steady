"use client";

// Compare different dimensions on one shared 0–100 scale (no second axis):
// 0–10 ratings are ×10, percentages stay as they are, and hours are indexed to the
// highest value in the period (= 100).

import { useState } from "react";
import { TimeChart } from "@/components/charts";
import { NativeSelect } from "@/components/form-controls";
import { SERIES } from "@/lib/domain";

export interface Measure {
  key: string;
  label: string;
  values: (number | null)[];
  scale: "x10" | "pct" | "index";
}

export function CompareChart({ labels, keys, measures, initial }: { labels: string[]; keys: string[]; measures: Measure[]; initial: string[] }) {
  const [chosen, setChosen] = useState<string[]>(initial);
  const rows = labels.map((label, i) => {
    const row: Record<string, string | number | null> = { label, key: keys[i] };
    for (const k of chosen) {
      const m = measures.find((x) => x.key === k);
      if (!m) continue;
      const v = m.values[i];
      const max = Math.max(...m.values.filter((x): x is number => x != null), 0);
      row[k] = v == null ? null : m.scale === "x10" ? Math.round(v * 100) / 10 : m.scale === "pct" ? Math.round(v) : max > 0 ? Math.round((v / max) * 100) : 0;
    }
    return row;
  });
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {[0, 1, 2].map((i) => (
          <NativeSelect key={i} aria-label={`Measure ${i + 1}`} className="h-8 w-56" value={chosen[i] ?? ""} onChange={(e) => {
            const next = [...chosen];
            if (e.target.value) next[i] = e.target.value; else next.splice(i, 1);
            setChosen([...new Set(next.filter(Boolean))].slice(0, 3));
          }}>
            <option value="">{i === 0 ? "Choose a measure" : "Add a measure…"}</option>
            {measures.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
          </NativeSelect>
        ))}
      </div>
      <TimeChart title="Compare dimensions" description="One shared 0–100 scale: ratings ×10, percentages as is, hours indexed to the period's highest value. Gaps = no data." data={rows}
        series={chosen.map((k, i) => ({ key: k, label: measures.find((m) => m.key === k)?.label ?? k, color: SERIES[(i + 1) as 1 | 2 | 3] }))} yMax={100} xLabel="Period" />
    </div>
  );
}
