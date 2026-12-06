"use client";

// Chart primitives. Conventions: thin marks, 2px lines, 4px rounded bar ends,
// recessive grid, one y-axis only, hover tooltip on every chart, a legend for
// two or more series, and a table view so no value depends on colour alone.
// Missing data is drawn as a gap, never as zero.

import { useState } from "react";
import {
  Bar, BarChart, Brush, CartesianGrid, Legend, Line, LineChart, PolarAngleAxis, PolarGrid, PolarRadiusAxis,
  Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { MouseHandlerDataParam } from "recharts/types/synchronisation/types";
import { cn } from "@/lib/utils";
import { Table2, LineChart as LineIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export interface SeriesDef {
  key: string;
  label: string;
  color: string;
}

type Row = Record<string, string | number | null>;

export type Granularity = "day" | "week" | "month";

const AXIS = { fill: "var(--axis)", fontSize: 11 };

function fmtVal(v: unknown, unit?: string, digits = 1) {
  if (v == null || v === "") return "—";
  const n = Number(v);
  if (Number.isNaN(n)) return String(v);
  return `${Number.isInteger(n) ? n : n.toFixed(digits)}${unit ?? ""}`;
}

function TooltipBox({ active, payload, label, unit, clickHint }: { active?: boolean; payload?: { name?: string; value?: unknown; color?: string; dataKey?: string }[]; label?: string; unit?: string; clickHint?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      <div className="mb-1 font-medium text-foreground">{label}</div>
      {clickHint && <div className="mb-1 text-[10px] text-muted-foreground">{clickHint}</div>}
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center gap-2 text-muted-foreground">
          <span className="inline-block size-2.5 rounded-sm" style={{ background: p.color }} aria-hidden />
          <span>{p.name}</span>
          <span className="ml-auto pl-3 font-medium text-foreground tabular">{fmtVal(p.value, unit)}</span>
        </div>
      ))}
    </div>
  );
}

function DataTable({ data, series, xLabel, unit }: { data: Row[]; series: SeriesDef[]; xLabel: string; unit?: string }) {
  return (
    <div className="max-h-72 overflow-auto rounded-lg border">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-muted">
          <tr>
            <th className="px-2 py-1.5 text-left font-medium">{xLabel}</th>
            {series.map((s) => <th key={s.key} className="px-2 py-1.5 text-right font-medium">{s.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {data.map((r, i) => (
            <tr key={i} className="border-t">
              <td className="px-2 py-1">{String(r.label ?? r.key ?? "")}</td>
              {series.map((s) => <td key={s.key} className="px-2 py-1 text-right tabular">{fmtVal(r[s.key], unit)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ChartCard({ title, description, children, table, empty, emptyText = "No data recorded in this period yet.", tools }: { title: string; description?: React.ReactNode; children: React.ReactNode; table?: React.ReactNode; empty?: boolean; emptyText?: string; tools?: React.ReactNode }) {
  const [showTable, setShowTable] = useState(false);
  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div className="space-y-1">
          <CardTitle className="text-sm font-semibold">{title}</CardTitle>
          {description && <CardDescription className="text-xs">{description}</CardDescription>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
        {tools}
        {table && !empty && (
          <button type="button" onClick={() => setShowTable((v) => !v)} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted" aria-label={showTable ? "Show chart" : "Show table"} title={showTable ? "Show chart" : "Show table"}>
            {showTable ? <LineIcon className="size-4" /> : <Table2 className="size-4" />}
          </button>
        )}
        </div>
      </CardHeader>
      <CardContent>
        {empty ? <div className="flex h-48 items-center justify-center text-sm text-muted-foreground">{emptyText}</div> : showTable ? table : children}
      </CardContent>
    </Card>
  );
}

function hasData(data: Row[], series: SeriesDef[]) {
  return data.some((r) => series.some((s) => r[s.key] != null && Number(r[s.key]) !== 0));
}

/**
 * Interactive time chart: hover details, click-through to the underlying records,
 * a brush to zoom into a date range, legend toggles to compare series, and an
 * optional day/week/month switch.
 */
export function TimeChart({
  title, description, data, series, kind = "line", unit, yMax, stacked, height = 220, xLabel = "Period", emptyText,
  onPointClick, clickHint, variants, defaultGranularity, brush,
}: {
  title: string;
  description?: React.ReactNode;
  data: Row[];
  series: SeriesDef[];
  kind?: "line" | "bar";
  unit?: string;
  yMax?: number;
  stacked?: boolean;
  height?: number;
  xLabel?: string;
  emptyText?: string;
  /** Called with the clicked row (e.g. to open that day's sessions). */
  onPointClick?: (row: Row, granularity?: Granularity) => void;
  clickHint?: string;
  /** Alternative data per granularity; shows a Day/Week/Month switch. */
  variants?: Partial<Record<Granularity, Row[]>>;
  defaultGranularity?: Granularity;
  /** Show a range brush (defaults to on for more than 24 points). */
  brush?: boolean;
}) {
  const [gran, setGran] = useState<Granularity | null>(defaultGranularity ?? null);
  const [hidden, setHidden] = useState<string[]>([]);
  const rows = (gran && variants?.[gran]) || data;
  const empty = !hasData(rows, series);
  const legend = series.length >= 2;
  const shownSeries = series.filter((s) => !hidden.includes(s.key));
  const showBrush = brush ?? rows.length > 120;
  const measured = rows.filter((r) => series.some((sr) => r[sr.key] != null));
  const handleClick = onPointClick
    ? (state: MouseHandlerDataParam) => {
        const i = Number(state?.activeIndex ?? state?.activeTooltipIndex);
        if (Number.isInteger(i) && rows[i]) onPointClick(rows[i], gran ?? defaultGranularity);
      }
    : undefined;
  const toggle = (key: string) => setHidden((h) => (h.includes(key) ? h.filter((k) => k !== key) : series.length - h.length > 1 ? [...h, key] : h));

  const tools = variants ? (
    <div role="tablist" aria-label="Granularity" className="inline-flex rounded-md border p-0.5">
      {(["day", "week", "month"] as const).filter((g) => variants[g]).map((g) => (
        <button key={g} role="tab" aria-selected={(gran ?? defaultGranularity) === g} onClick={() => setGran(g)}
          className={cn("rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:text-foreground", (gran ?? defaultGranularity) === g && "bg-primary/10 font-medium text-primary")}>
          {g === "day" ? "Daily" : g === "week" ? "Weekly" : "Monthly"}
        </button>
      ))}
    </div>
  ) : undefined;

  const common = (
    <>
      <CartesianGrid vertical={false} stroke="var(--grid)" />
      <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} minTickGap={16} />
      <YAxis tick={AXIS} tickLine={false} axisLine={false} width={34} domain={yMax != null ? [0, yMax] : [0, "auto"]} allowDecimals />
      <Tooltip content={<TooltipBox unit={unit} clickHint={onPointClick ? clickHint ?? "Click to open the records" : undefined} />} cursor={kind === "bar" ? { fill: "var(--grid)" } : { stroke: "var(--axis)", strokeDasharray: "3 3" }} />
      {legend && (
        <Legend
          iconType="square" iconSize={9} wrapperStyle={{ fontSize: 11, color: "var(--axis)", cursor: "pointer" }}
          onClick={(e) => { const k = (e as { dataKey?: unknown }).dataKey; if (typeof k === "string") toggle(k); }}
          formatter={(value, entry) => <span style={{ opacity: hidden.includes(String((entry as { dataKey?: unknown }).dataKey)) ? 0.4 : 1 }}>{value}</span>}
        />
      )}
      {showBrush && <Brush dataKey="label" height={16} travellerWidth={6} stroke="var(--border)" fill="var(--muted)" />}
    </>
  );
  // With one or two measurements a line chart says little; show the values instead.
  if (kind === "line" && !empty && measured.length < 3) {
    return (
      <ChartCard title={title} description={description} tools={tools}>
        <div className="flex min-h-40 flex-col justify-center gap-3">
          <ul className="space-y-2">
            {measured.map((r, i) => (
              <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-lg bg-muted/50 px-3 py-2 text-sm">
                <span className="text-muted-foreground">{String(r.label ?? r.key ?? "")}</span>
                <span className="flex flex-wrap gap-x-4">
                  {series.filter((sr) => r[sr.key] != null).map((sr) => (
                    <span key={sr.key} className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: sr.color }} aria-hidden />{sr.label} <strong className="tabular">{fmtVal(r[sr.key], unit)}</strong></span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">{measured.length === 1 ? "One measurement" : "Two measurements"} in this period — a trend line appears from three.</p>
        </div>
      </ChartCard>
    );
  }

  return (
    <ChartCard title={title} description={description} empty={empty} emptyText={emptyText} tools={tools}
      table={<DataTable data={rows} series={series} xLabel={gran ? (gran === "day" ? "Day" : gran === "week" ? "Week of" : "Month") : xLabel} unit={unit} />}>
      <div style={{ height: height + (showBrush ? 24 : 0) }} role="img" aria-label={`${title} chart. Use the table button for the values.${legend ? " Click a legend entry to hide or show a series." : ""}`} className={onPointClick ? "cursor-pointer" : undefined}>
        <ResponsiveContainer width="100%" height="100%">
          {kind === "bar" ? (
            <BarChart data={rows} barCategoryGap="20%" onClick={handleClick}>
              {common}
              {series.map((s) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  fill={s.color}
                  hide={hidden.includes(s.key)}
                  stackId={stacked ? "a" : undefined}
                  radius={stacked ? (s.key === shownSeries.at(-1)?.key ? [4, 4, 0, 0] : [0, 0, 0, 0]) : [4, 4, 0, 0]}
                  stroke="var(--card)"
                  strokeWidth={stacked ? 1 : 0}
                  maxBarSize={36}
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          ) : (
            <LineChart data={rows} onClick={handleClick}>
              {common}
              {series.map((s) => (
                <Line key={s.key} type="linear" dataKey={s.key} name={s.label} hide={hidden.includes(s.key)} stroke={s.color} strokeWidth={2} dot={{ r: rows.length > 60 ? 0 : 2.5, fill: s.color, strokeWidth: 0 }} activeDot={{ r: 4, stroke: "var(--card)", strokeWidth: 2 }} connectNulls={false} isAnimationActive={false} />
              ))}
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function RadarDims({ title, description, data, series, height = 300 }: { title: string; description?: React.ReactNode; data: Row[]; series: SeriesDef[]; height?: number }) {
  const empty = !data.some((r) => series.some((s) => r[s.key] != null));
  return (
    <ChartCard title={title} description={description} empty={empty} emptyText="Run a self-assessment to see the dimensions." table={<DataTable data={data} series={series} xLabel="Dimension" />}>
      <div style={{ height }} role="img" aria-label={`${title}. Use the table button for the values.`}>
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={data} outerRadius="72%">
            <PolarGrid stroke="var(--grid)" />
            <PolarAngleAxis dataKey="label" tick={{ ...AXIS, fontSize: 10 }} />
            <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
            {series.map((s, i) => (
              <Radar key={s.key} dataKey={s.key} name={s.label} stroke={s.color} fill={s.color} fillOpacity={i === 0 ? 0.18 : 0.05} strokeWidth={2} isAnimationActive={false} />
            ))}
            <Tooltip content={<TooltipBox />} />
            {series.length >= 2 && <Legend iconType="square" iconSize={9} wrapperStyle={{ fontSize: 11, color: "var(--axis)" }} />}
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

/** Horizontal 0-100 meter for a single score. */
export function Meter({ value, label, max = 100 }: { value: number | null; label: string; max?: number }) {
  const pct = value == null ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular">{value == null ? "no data" : `${Number(value).toFixed(1)}${max === 100 ? "" : ` / ${max}`}`}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value ?? undefined} aria-label={label}>
        <div className="h-full rounded-full bg-[color:var(--series-1)]" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
