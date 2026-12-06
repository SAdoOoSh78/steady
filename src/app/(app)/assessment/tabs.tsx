"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/assessment", label: "Overview" },
  { href: "/assessment/screening", label: "Validated screening" },
  { href: "/assessment/history", label: "History" },
  { href: "/assessment/method", label: "Method & sources" },
];

export function AssessmentTabs() {
  const path = usePathname().replace(/\/$/, "");
  return (
    <nav aria-label="Assessment sections" className="-mt-2 mb-6 flex gap-1 overflow-x-auto border-b">
      {TABS.map((t) => {
        const active = t.href === "/assessment" ? path === "/assessment" : path.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined}
            className={cn("-mb-px shrink-0 border-b-2 border-transparent px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground", active && "border-primary font-medium text-foreground")}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
