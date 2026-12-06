"use client";

import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { useSaveState } from "@/lib/save-status";
import { cn } from "@/lib/utils";

/** Always-visible "Saving… / Saved / Failed to save" status for every database write. */
export function SaveIndicator({ compact = false }: { compact?: boolean }) {
  const s = useSaveState();
  const shown = s.status !== "idle";
  return (
    <div role="status" aria-live="polite" className={cn("flex items-center gap-1.5 text-xs", !shown && "text-muted-foreground/60")}>
      {s.status === "saving" && <><LoaderCircle className="size-3.5 animate-spin" aria-hidden /> {!compact && "Saving…"}<span className="sr-only">Saving</span></>}
      {s.status === "saved" && <><CircleCheck className="size-3.5 text-[color:var(--status-good)]" aria-hidden /> {!compact && "Saved"}<span className="sr-only">Saved</span></>}
      {s.status === "failed" && <><CircleAlert className="size-3.5 text-[color:var(--status-critical)]" aria-hidden /> <span className="text-[color:var(--status-critical)]">{compact ? "Not saved" : s.message ?? "Failed to save"}</span></>}
      {s.status === "idle" && !compact && <span>{s.at ? "All changes saved" : "No unsaved changes"}</span>}
    </div>
  );
}
