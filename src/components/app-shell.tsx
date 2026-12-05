"use client";

import Link from "next/link";
import { asset } from "@/lib/nav";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BriefcaseBusiness, CalendarCheck, FileText, Fingerprint, Gauge, HeartHandshake, LayoutDashboard,
  LogOut, Menu, Settings, Timer, TrendingUp, Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/theme-toggle";
import { signOut } from "@/app/actions/auth";

export const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/sessions", label: "Sessions", icon: Timer },
  { href: "/checkin", label: "Daily check-in", icon: CalendarCheck },
  { href: "/urges", label: "Urges & thoughts", icon: Zap },
  { href: "/attachment", label: "Emotional attachment", icon: HeartHandshake },
  { href: "/identity", label: "Identity & dependency", icon: Fingerprint },
  { href: "/impact", label: "Functional impact", icon: BriefcaseBusiness },
  { href: "/assessment", label: "Self-assessment", icon: Gauge },
  { href: "/progress", label: "Progress & trends", icon: TrendingUp },
  { href: "/reports", label: "Reports", icon: FileText },
  { href: "/settings", label: "Settings & data", icon: Settings },
] as const;

const MOBILE_PRIMARY = ["/dashboard", "/sessions", "/checkin", "/urges"];

function isActive(path: string, href: string) {
  return path === href || path.startsWith(href + "/");
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav className="flex flex-col gap-0.5" aria-label="Main">
      {NAV.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          onClick={onNavigate}
          aria-current={isActive(path, href) ? "page" : undefined}
          className={cn(
            "flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
            isActive(path, href) && "bg-muted font-medium text-foreground",
          )}
        >
          <Icon className="size-4 shrink-0" aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2 px-3 font-semibold tracking-tight">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={asset("/icon.svg")} alt="" className="size-6 rounded-md" />
      Steady
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r bg-card/60 px-3 py-5 lg:flex">
        <Brand />
        <div className="flex-1 overflow-y-auto">
          <NavLinks />
        </div>
        <div className="flex items-center justify-between gap-2 px-1">
          <ThemeToggle />
          <form action={signOut}>
            <button type="submit" className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
              <LogOut className="size-4" aria-hidden /> Sign out
            </button>
          </form>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b bg-background/90 px-4 py-3 backdrop-blur lg:hidden">
        <Brand />
        <ThemeToggle />
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pb-12">{children}</main>

      {/* Mobile bottom navigation */}
      <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {NAV.filter((n) => MOBILE_PRIMARY.includes(n.href)).map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={isActive(path, href) ? "page" : undefined}
            className={cn("flex flex-col items-center gap-1 py-2.5 text-[11px] text-muted-foreground", isActive(path, href) && "text-foreground")}
          >
            <Icon className="size-5" aria-hidden />
            {label.split(" ")[0]}
          </Link>
        ))}
        <button type="button" onClick={() => setOpen(true)} className="flex flex-col items-center gap-1 py-2.5 text-[11px] text-muted-foreground">
          <Menu className="size-5" aria-hidden />
          More
        </button>
      </nav>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-72 p-4">
          <SheetHeader className="px-1">
            <SheetTitle>Steady</SheetTitle>
          </SheetHeader>
          <NavLinks onNavigate={() => setOpen(false)} />
          <form action={signOut} className="mt-auto">
            <button type="submit" className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted">
              <LogOut className="size-4" aria-hidden /> Sign out
            </button>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
