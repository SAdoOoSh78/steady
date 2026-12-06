"use client";

import { useState } from "react";
import { toast } from "sonner";
import { savePreferences } from "@/app/actions/planner";
import { SwitchRow } from "@/components/form-controls";

/** Autosaves on change. */
export function DiscreetToggle({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  return (
    <div className="mb-3 border-b pb-3">
      <SwitchRow
        label="Discreet wording for planned-session reminders"
        hint="Shows neutral text such as “Planned end time” instead of naming sessions."
        checked={on}
        onChange={async (v) => {
          setOn(v);
          const res = await savePreferences({ discreet_reminders: v });
          if (!res.ok) { setOn(!v); toast.error(res.error); }
        }}
      />
    </div>
  );
}
