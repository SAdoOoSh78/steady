"use client";

import { ClientPage } from "@/components/client-page";
import { redirect } from "@/lib/nav";
import { getContext } from "@/lib/data";
import { DEFAULT_BASELINE } from "@/lib/baseline";
import { WelcomeForm } from "./welcome-form";

async function load() {
  const { profile } = await getContext();
  if (profile.onboarded_at) redirect("/dashboard");
  const measurements = DEFAULT_BASELINE.filter((b) => b.category === "measurement");
  const observations = DEFAULT_BASELINE.filter((b) => b.category !== "measurement");

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Welcome to Steady</h1>
        <p className="text-muted-foreground">
          A private monitoring tool for understanding your relationship with femdom pornography: consumption, sexual
          gratification, emotional attachment, identity, reliance and everyday functioning. The aim is understanding and
          control on your own terms. It does not assume permanent abstinence.
        </p>
      </div>

      <section className="space-y-3 rounded-xl border bg-card p-5">
        <h2 className="font-medium">Your historical baseline</h2>
        <p className="text-sm text-muted-foreground">
          These are values you reported about an <strong>earlier period</strong>. They will be stored as history,
          clearly labelled, and you can edit them any time in Settings. They are <strong>never</strong> used as current
          measurements and never feed any score.
        </p>
        <table className="w-full text-sm">
          <tbody>
            {measurements.map((m) => (
              <tr key={m.label} className="border-t">
                <td className="py-1.5 pr-3">{m.label}</td>
                <td className="py-1.5 text-right font-medium">{m.value_text}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer">Historical observations and previous attempts ({observations.length})</summary>
          <ul className="mt-2 list-disc space-y-0.5 pl-5">
            {observations.map((o) => <li key={o.label}>{o.label}</li>)}
          </ul>
        </details>
      </section>

      <section className="space-y-2 rounded-xl border bg-card p-5 text-sm">
        <h2 className="font-medium">What happens next</h2>
        <p className="text-muted-foreground">
          No current scores are assigned from your history. After this step you will be asked to complete four initial
          assessments (emotional attachment, identity, dependency and functional impact) and start daily check-ins.
          Estimated assessments only appear once enough real data exists.
        </p>
      </section>

      <WelcomeForm />
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Welcome"} />;
}
