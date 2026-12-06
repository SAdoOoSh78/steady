"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/progress", label: "Trends" },
  { href: "/progress/routine", label: "Routine & consumption" },
  { href: "/progress/goals", label: "Goals" },
  { href: "/progress/tools", label: "Tools" },
];

export function ProgressTabs() {
  const path = usePathname();
  return (
    <nav aria-label="Progress sections" className="-mt-2 mb-2 flex gap-1 overflow-x-auto border-b">
      {TABS.map((t) => {
        const active = t.href === "/progress" ? path === "/progress" || path === "/progress/" : path.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined}
            className={cn("shrink-0 border-b-2 border-transparent px-3 py-2 text-sm text-muted-foreground hover:text-foreground", active && "border-primary font-medium text-foreground")}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
