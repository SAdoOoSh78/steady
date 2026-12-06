"use client";

import { ClientPage, type PageArgs } from "@/components/client-page";
import { getScreenings } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { INSTRUMENTS, scoreInstrument, type ValidatedKey } from "@/lib/instruments";
import { notFound } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { LinkButton, PageHeader, Section } from "@/components/page";
import { PositiveChip } from "@/components/assessment/severity-ui";
import { DeleteButton } from "@/components/delete-button";
import { deleteScreening } from "@/app/actions/screening";

function RangeBar({ value, min, max, cutoff }: { value: number; min: number; max: number; cutoff: number }) {
  const pos = (v: number) => ((v - min) / (max - min)) * 100;
  return (
    <div className="pt-6 pb-5">
      <div className="relative h-3 rounded-full bg-muted" role="img" aria-label={`Score ${value} on a range of ${min} to ${max}; cut-off ${cutoff}`}>
        <div className="absolute inset-y-0 right-0 rounded-r-full" style={{ left: `${pos(cutoff)}%`, background: "color-mix(in oklab, var(--sev-4) 22%, transparent)" }} />
        <div className="absolute -inset-y-1.5 w-0.5 bg-foreground/50" style={{ left: `${pos(cutoff)}%` }} />
        <span className="absolute -top-6 -translate-x-1/2 text-[11px] whitespace-nowrap text-muted-foreground" style={{ left: `${pos(cutoff)}%` }}>cut-off {cutoff}</span>
        <div className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary shadow" style={{ left: `${pos(value)}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground tabular"><span>{min}</span><span>{max}</span></div>
    </div>
  );
}

async function load({ searchParams }: PageArgs) {
  const sp = await searchParams;
  const { rows } = await getScreenings();
  const r = rows.find((x) => x.id === sp.id && x.kind === "validated");
  if (!r) notFound();
  const inst = INSTRUMENTS[r!.instrument as ValidatedKey];
  if (!inst) notFound();
  const score = scoreInstrument(inst, r!.answers);
  const previous = rows.filter((x) => x.instrument === inst.key && x.completed_on < r!.completed_on && x.total != null)[0] ?? null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader eyebrow={`Validated screening · ${inst.short}`} title={`${inst.short} result`} description={`Completed ${formatDate(r!.completed_on, "d MMMM yyyy")}. Scored with the published rules (${inst.version}).`}
        actions={<>
          <LinkButton href={`/assessment/screening/take?i=${inst.key}&id=${r!.id}`} variant="outline" size="sm">Edit answers</LinkButton>
          <LinkButton href={`/assessment/screening/take?i=${inst.key}`} size="sm">Take again</LinkButton>
        </>} />

      <Section title="Score">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-4xl font-semibold tracking-tight tabular">{score.total ?? "—"}<span className="ml-1 text-base font-normal text-muted-foreground">/ {inst.range[1]}</span></div>
            {previous && <div className="mt-1 text-sm text-muted-foreground">Previously {previous.total} on {formatDate(previous.completed_on, "d MMM yyyy")}</div>}
          </div>
          <PositiveChip positive={score.positive} />
        </div>
        {score.total != null && <RangeBar value={score.total} min={inst.range[0]} max={inst.range[1]} cutoff={inst.cutoff} />}
        <p className="text-sm leading-relaxed">{score.interpretation}</p>
        <p className="mt-2 text-sm text-muted-foreground">{score.positive ? "A score at or above the cut-off means a clinical assessment would be more likely to find a problem than for people below it. It is worth discussing with a professional if it worries you." : "A score below the cut-off makes a problem less likely but does not rule one out."}</p>
      </Section>

      {score.factors.length > 0 && (
        <Section title="Factors" description="Factor sums describe where the total comes from. The authors publish a cut-off for the total only.">
          <div className="space-y-3">
            {score.factors.map((f) => (
              <div key={f.key}>
                <div className="flex justify-between gap-3 text-sm"><span><span className="font-medium">{f.label}</span> <span className="text-muted-foreground">— {f.meaning}</span></span><span className="tabular">{f.sum ?? "—"} <span className="text-muted-foreground">/ {f.max}</span></span></div>
                <div className="mt-1 h-2 rounded-full bg-muted"><div className="h-full rounded-full bg-primary/70" style={{ width: `${f.sum == null ? 0 : ((f.sum - f.min) / (f.max - f.min)) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section title="Your answers">
        <ol className="divide-y text-sm">
          {inst.items.map((item, i) => {
            const v = r!.answers[item.id];
            const opt = inst.scale.find((o) => o.value === v);
            const high = v === inst.scale.at(-1)!.value;
            return (
              <li key={item.id} className="flex gap-3 py-2">
                <span className="w-5 shrink-0 text-muted-foreground tabular">{i + 1}.</span>
                <span className="flex-1">{item.text}</span>
                <span className={cn("shrink-0 text-right", high && "font-medium")}>{opt ? `${opt.value}${opt.label !== String(opt.value) ? ` · ${opt.label}` : ""}` : "—"}</span>
              </li>
            );
          })}
        </ol>
        {r!.notes && <p className="mt-3 rounded-lg bg-muted/50 px-3 py-2 text-sm whitespace-pre-wrap">{r!.notes}</p>}
      </Section>

      <Section title="About this instrument">
        <div className="space-y-2 text-sm">
          <p><strong>Accuracy.</strong> {inst.accuracy}</p>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">{inst.limitations.map((l) => <li key={l}>{l}</li>)}</ul>
          <p className="text-xs text-muted-foreground">{inst.citation} <a className="text-primary hover:underline" href={`https://doi.org/${inst.doi}`} target="_blank" rel="noreferrer noopener">doi:{inst.doi}</a> · {inst.license}</p>
        </div>
      </Section>

      <DeleteButton action={deleteScreening.bind(null, r!.id)} redirectTo="/assessment/screening" what={`this ${inst.short} result`} />
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title="Screening result" />;
}
