"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { completeOnboarding } from "@/app/actions/settings";
import { Button } from "@/components/ui/button";
import { Field, NativeSelect } from "@/components/form-controls";

export function WelcomeForm() {
  const zones = useMemo(() => Intl.supportedValuesOf("timeZone"), []);
  const [tz, setTz] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Amsterdam");
  const [pending, start] = useTransition();

  return (
    <div className="space-y-4 rounded-xl border bg-card p-5">
      <Field label="Your timezone" htmlFor="tz" hint="Days, weeks and times are calculated in this timezone.">
        <NativeSelect id="tz" value={tz} onChange={(e) => setTz(e.target.value)}>
          {zones.map((z) => <option key={z} value={z}>{z}</option>)}
        </NativeSelect>
      </Field>
      <Button
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await completeOnboarding({ timezone: tz });
            if (res && !res.ok) toast.error(res.error);
          })
        }
      >
        {pending ? "Setting up…" : "Store baseline and continue"}
      </Button>
    </div>
  );
}
