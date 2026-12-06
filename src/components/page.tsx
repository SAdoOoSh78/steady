// Shared presentational building blocks (server-safe).

import Link from "next/link";
import { ArrowDown, ArrowUp, CircleAlert, Info, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RANGE_KEYS, RANGE_LABELS, type RangeKey } from "@/lib/dates";

export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: React.ReactNode; actions?: React.ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1.5">
        {eyebrow && <div className="text-xs font-semibold tracking-wide text-primary uppercase">{eyebrow}</div>}
        <h1 className="text-[1.65rem] leading-tight font-semibold tracking-tight text-balance">{title}</h1>
        {description && <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground text-pretty">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function LinkButton({
  href, children, variant = "default", size = "default", className, prefetch,
}: {
  href: string;
  children: React.ReactNode;
  variant?: "default" | "outline" | "secondary" | "ghost" | "link" | "destructive";
  size?: "default" | "sm" | "lg" | "xs";
  className?: string;
  prefetch?: boolean;
}) {
  return (
    <Link href={href} prefetch={prefetch} className={cn(buttonVariants({ variant, size }), className)}>
      {children}
    </Link>
  );
}

export function Section({ title, description, actions, children, className }: { title: string; description?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle className="text-[0.95rem] font-semibold tracking-tight">{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {actions}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function StatCard({ label, value, sub, className, href, how }: { label: string; value: React.ReactNode; sub?: React.ReactNode; className?: string; href?: string; how?: string }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span>{label}</span>
        {how && (
          <span className="group/how relative" onClick={(e) => e.preventDefault()}>
            <Info className="size-3.5" aria-label={`How is "${label}" calculated?`} tabIndex={0} />
            <span role="tooltip" className="pointer-events-none invisible absolute top-5 right-0 z-50 w-60 rounded-md border bg-popover px-2.5 py-1.5 text-[11px] font-normal text-popover-foreground opacity-0 shadow-md group-hover/how:visible group-hover/how:opacity-100 group-focus-within/how:visible group-focus-within/how:opacity-100">{how}</span>
          </span>
        )}
      </div>
      <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular">{value}</div>
      {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
    </>
  );
  return href ? (
    <Link href={href} className={cn("block rounded-xl border bg-card p-4 shadow-card transition-colors hover:border-primary/40 hover:bg-accent/40", className)}>{body}</Link>
  ) : (
    <div className={cn("rounded-xl border bg-card p-4 shadow-card", className)}>{body}</div>
  );
}

export function StatGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{children}</div>;
}

export function EmptyState({ title, description, action }: { title: string; description?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-6 py-10 text-center">
      <p className="font-medium">{title}</p>
      {description && <p className="max-w-md text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** A collapsible explanation of how a number is calculated. */
export function HowCalculated({ children, title = "How is this calculated?" }: { children: React.ReactNode; title?: string }) {
  return (
    <details className="group mt-3 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-muted-foreground select-none">
        <Info className="size-3.5" aria-hidden /> {title}
      </summary>
      <div className="mt-2 space-y-2 text-muted-foreground [&_code]:rounded [&_code]:bg-muted [&_code]:px-1">{children}</div>
    </details>
  );
}

export function Notice({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "warning" }) {
  return (
    <div className={cn("flex gap-2 rounded-lg border px-3 py-2.5 text-sm", tone === "warning" ? "border-[color:var(--status-warning)]/50 bg-[color:var(--status-warning)]/10" : "bg-muted/40 text-muted-foreground")}>
      {tone === "warning" ? <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> : <Info className="mt-0.5 size-4 shrink-0" aria-hidden />}
      <div>{children}</div>
    </div>
  );
}

/** Range filter as links, so it works without client JavaScript and keeps the URL shareable with yourself. */
export function RangeTabs({ current, basePath, extra }: { current: RangeKey; basePath: string; extra?: Record<string, string> }) {
  return (
    <div role="tablist" aria-label="Time range" className="inline-flex max-w-full gap-1 overflow-x-auto rounded-lg border bg-card p-1">
      {RANGE_KEYS.map((k) => (
        <Link
          key={k}
          role="tab"
          aria-selected={k === current}
          href={{ pathname: basePath, query: { ...extra, range: k } }}
          scroll={false}
          className={cn("shrink-0 rounded-md px-2.5 py-1 text-xs whitespace-nowrap text-muted-foreground hover:text-foreground", k === current && "bg-primary/10 font-medium text-primary")}
        >
          {RANGE_LABELS[k]}
        </Link>
      ))}
    </div>
  );
}

/**
 * Change indicator. `goodWhen` says which direction matches the user's stated goals;
 * "neutral" shows direction only, for things like attachment where a change is not labelled progress.
 */
export function Change({ current, previous, unit = "", goodWhen = "neutral", digits = 1 }: { current: number | null | undefined; previous: number | null | undefined; unit?: string; goodWhen?: "lower" | "higher" | "neutral"; digits?: number }) {
  if (current == null || previous == null) return <span className="text-xs text-muted-foreground">no comparison</span>;
  const diff = current - previous;
  const same = Math.abs(diff) < 10 ** -digits / 2;
  const Icon = same ? Minus : diff > 0 ? ArrowUp : ArrowDown;
  const favourable = goodWhen === "neutral" || same ? null : (goodWhen === "lower") === diff < 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-xs tabular",
        favourable === true && "text-[color:var(--status-good)]",
        favourable === false && "text-[color:var(--status-critical)]",
        favourable === null && "text-muted-foreground",
      )}
    >
      <Icon className="size-3" aria-hidden />
      {same ? "no change" : `${diff > 0 ? "+" : ""}${diff.toFixed(digits)}${unit}`}
      <span className="sr-only">{favourable === true ? "(in the direction of your goals)" : favourable === false ? "(against your goals)" : ""}</span>
    </span>
  );
}

export function fmt(v: number | null | undefined, digits = 1, suffix = ""): string {
  if (v == null || Number.isNaN(v)) return "—";
  return `${Number(v).toFixed(digits)}${suffix}`;
}

export const NOT_CLINICAL =
  "Personal self-monitoring indicator. It is not a clinical measure and does not diagnose any condition.";

