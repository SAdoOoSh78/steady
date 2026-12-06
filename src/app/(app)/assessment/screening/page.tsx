"use client";

import Link from "next/link";
import { ClipboardList, FileInput, Pencil, Stethoscope, Timer } from "lucide-react";
import { ClientPage } from "@/components/client-page";
import { getScreenings } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { round } from "@/lib/analytics/stats";
import { EXTERNAL_INSTRUMENTS, INSTRUMENTS, instrumentLabel, PROFESSIONAL_OUTCOMES, SCREENING_KIND_LABEL } from "@/lib/instruments";
import { TimeChart } from "@/components/charts";
import { EmptyState, LinkButton, Notice, PageHeader, Section } from "@/components/page";
import { PositiveChip } from "@/components/assessment/severity-ui";
import { DeleteButton } from "@/components/delete-button";
import { deleteScreening } from "@/app/actions/screening";
import { SERIES } from "@/lib/domain";
import { AssessmentTabs } from "../tabs";

async function load() {
  const { rows, available } = await getScreenings();
  const latest = (k: string) => rows.find((r) => r.instrument === k) ?? null;
  const trends = Object.values(INSTRUMENTS).map((inst) => ({
    inst,
    rows: rows.filter((r) => r.instrument === inst.key && r.total != null).sort((a, b) => a.completed_on.localeCompare(b.completed_on)),
  })).filter((t) => t.rows.length >= 2);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Assess" title="Validated screening"
        description="Published questionnaires with their original wording, scoring and cut-offs. Use them every few months to check your own monitoring estimate against a recognised instrument." />
      <AssessmentTabs />

      {!available && (
        <Notice tone="warning">
          Screening results need one database update before they can be saved. Open the Supabase SQL editor and run <code>supabase/migrations/20261207000100_screening_and_assessment_v3.sql</code> from this project.
        </Notice>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {Object.values(INSTRUMENTS).map((inst) => {
          const last = latest(inst.key);
          return (
            <div key={inst.key} className="flex flex-col rounded-xl border bg-card p-5 shadow-card">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold tracking-wide text-primary uppercase">{inst.short}</div>
                  <h2 className="mt-0.5 font-semibold">{inst.name}</h2>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"><Timer className="size-3" aria-hidden /> ~{inst.minutes} min</span>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{inst.measures}</p>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                <div><dt className="text-xs text-muted-foreground">Items</dt><dd className="font-medium">{inst.items.length}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Range</dt><dd className="font-medium tabular">{inst.range[0]}–{inst.range[1]}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Cut-off</dt><dd className="font-medium tabular">≥ {inst.cutoff}</dd></div>
              </dl>
              <p className="mt-3 text-xs text-muted-foreground">{inst.citation} <a className="text-primary hover:underline" href={`https://doi.org/${inst.doi}`} target="_blank" rel="noreferrer noopener">doi:{inst.doi}</a></p>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4">
                {last ? (
                  <Link href={`/assessment/screening/view?id=${last.id}`} className="flex items-center gap-2 text-sm hover:underline">
                    <span className="tabular font-medium">{round(Number(last.total), 0)}</span>
                    <span className="text-muted-foreground">on {formatDate(last.completed_on, "d MMM yyyy")}</span>
                    <PositiveChip positive={last.positive} />
                  </Link>
                ) : <span className="text-sm text-muted-foreground">Not completed yet</span>}
                <LinkButton href={`/assessment/screening/take?i=${inst.key}`} size="sm">{last ? "Take again" : "Start"}</LinkButton>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Link href="/assessment/screening/record?kind=external" className="flex gap-3 rounded-xl border bg-card p-4 shadow-card transition-colors hover:border-primary/40 hover:bg-accent/40">
          <FileInput className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <div>
            <div className="font-medium">Enter a result completed elsewhere</div>
            <p className="text-sm text-muted-foreground">For example the {EXTERNAL_INSTRUMENTS.ppcs18.short} (cut-off {EXTERNAL_INSTRUMENTS.ppcs18.cutoff}) from the original publication, or another recognised questionnaire.</p>
          </div>
        </Link>
        <Link href="/assessment/screening/record?kind=professional" className="flex gap-3 rounded-xl border bg-card p-4 shadow-card transition-colors hover:border-primary/40 hover:bg-accent/40">
          <Stethoscope className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <div>
            <div className="font-medium">Record a professional assessment</div>
            <p className="text-sm text-muted-foreground">What a GP, psychologist, psychiatrist or sexologist concluded — kept separately from every score in the app.</p>
          </div>
        </Link>
      </div>

      {trends.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {trends.map(({ inst, rows: rs }) => (
            <TimeChart key={inst.key} title={`${inst.short} over time`} description={`Total (${inst.range[0]}–${inst.range[1]}); cut-off ${inst.cutoff}.`} xLabel="Completed"
              data={rs.map((r) => ({ key: r.id, label: formatDate(r.completed_on, "d MMM yy"), total: Number(r.total), cutoff: inst.cutoff }))}
              series={[{ key: "total", label: "Total", color: SERIES[1] }, { key: "cutoff", label: "Cut-off", color: SERIES[8] }]}
              yMax={inst.range[1]} brush={false} height={200} />
          ))}
        </div>
      )}

      <Section title="All results" description="Screening results and professional assessments, newest first. Nothing here changes your monitoring estimate.">
        {!rows.length ? (
          <EmptyState title="No results yet" description="Start with the BPS — five questions, about a minute." action={<LinkButton href="/assessment/screening/take?i=bps" size="sm"><ClipboardList aria-hidden /> Take the BPS</LinkButton>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="text-left"><th className="py-1.5 font-medium">Date</th><th className="py-1.5 font-medium">Result</th><th className="py-1.5 font-medium">Kind</th><th className="py-1.5 text-right font-medium">Score</th><th className="py-1.5 pl-4 font-medium">Classification</th><th /></tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const href = r.kind === "validated" ? `/assessment/screening/view?id=${r.id}` : `/assessment/screening/record?kind=${r.kind}&id=${r.id}`;
                  return (
                    <tr key={r.id} className="border-t">
                      <td className="py-2 pr-3 whitespace-nowrap">{formatDate(r.completed_on, "d MMM yyyy")}</td>
                      <td className="py-2 pr-3"><Link href={href} className="font-medium hover:underline">{instrumentLabel(r.instrument)}</Link>{r.kind === "professional" && r.professional_role && <span className="text-muted-foreground"> · {r.professional_role}</span>}</td>
                      <td className="py-2 pr-3 text-muted-foreground">{SCREENING_KIND_LABEL[r.kind]}</td>
                      <td className="py-2 text-right tabular">{r.total == null ? "—" : `${round(Number(r.total), 0)}${r.cutoff != null ? ` / ${round(Number(r.cutoff), 0)}` : ""}`}</td>
                      <td className="py-2 pl-4">{r.kind === "professional" ? <span>{PROFESSIONAL_OUTCOMES.find((o) => o.value === r.outcome)?.label}{r.diagnosis ? ` — ${r.diagnosis}` : ""}</span> : <PositiveChip positive={r.positive} />}</td>
                      <td className="py-2 text-right whitespace-nowrap">
                        <LinkButton href={r.kind === "validated" ? `/assessment/screening/take?i=${r.instrument}&id=${r.id}` : href} size="xs" variant="ghost"><Pencil aria-hidden /> Edit</LinkButton>
                        <DeleteButton size="icon-sm" action={deleteScreening.bind(null, r.id)} what={`this ${instrumentLabel(r.instrument)} result`} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title="Validated screening" />;
}
