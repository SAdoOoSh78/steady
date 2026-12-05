"use client";

import { useTransition } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { buttonVariants } from "@/components/ui/button";
import { downloadExport, downloadReport, type ExportFormat } from "@/lib/downloads";

type Props =
  | { kind: "export"; format: ExportFormat; children: React.ReactNode }
  | { kind: "report"; format: "csv" | "pdf"; query: Record<string, string>; children: React.ReactNode };

/** Builds the file in the browser and saves it. */
export function DownloadButton(props: Props) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className={buttonVariants({ variant: "outline" })}
      onClick={() =>
        start(async () => {
          try {
            if (props.kind === "export") await downloadExport(props.format);
            else await downloadReport(props.format, props.query);
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "The file could not be created.");
          }
        })
      }
    >
      <Download aria-hidden /> {pending ? "Preparing…" : props.children}
    </button>
  );
}
