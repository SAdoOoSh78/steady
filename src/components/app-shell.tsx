"use client";

import Link from "next/link";
import { asset } from "@/lib/nav";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BriefcaseBusiness, CalendarCheck, CalendarDays, CalendarRange, FileText, Fingerprint, Gauge, HeartHandshake, LayoutDashboard,
  Link2, LogOut, Menu, PanelRightClose, PanelRightOpen, Settings, ShieldAlert, Timer, TrendingUp, Zap, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/theme-toggle";
import { signOut } from "@/app/actions/auth";
import { savePreferences } from "@/app/actions/planner";
import { QuickAdd } from "@/components/quick-add";
import { SaveIndicator } from "@/components/save-indicator";
import { InfoPanel } from "@/components/info-panel";

type NavItem = { href: string; label: string; icon: LucideIcon };

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Overview",
    items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    label: "Record",
    items: [
      { href: "/sessions", label: "Session tracker", icon: Timer },
      { href: "/checkin", label: "Daily check-in", icon: CalendarCheck },
      { href: "/urges", label: "Urges & thoughts", icon: Zap },
    ],
  },
  {
    label: "Assess",
    items: [
      { href: "/assessment", label: "Assessment & screening", icon: Gauge },
      { href: "/attachment", label: "Emotional attachment", icon: HeartHandshake },
      { href: "/identity", label: "Identity attachment", icon: Fingerprint },
      { href: "/dependency", label: "Dependency", icon: Link2 },
      { href: "/control", label: "Loss of control", icon: ShieldAlert },
      { href: "/impact", label: "Functional impact", icon: BriefcaseBusiness },
    ],
  },
  {
    label: "Plan",
    items: [
      { href: "/planner/day", label: "Daily planner", icon: CalendarDays },
      { href: "/planner/week", label: "Weekly planner", icon: CalendarRange },
    ],
  },
  {
    label: "Understand",
    items: [
      { href: "/progress", label: "Progress & trends", icon: TrendingUp },
      { href: "/reports", label: "Reports", icon: FileText },
    ],
  },
  {
    label: "",
    items: [{ href: "/settings", label: "Settings", icon: Settings }],
  },
];

export const NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

const MOBILE_PRIMARY = ["/dashboard", "/planner/day"];

function isActive(path: string, href: string) {
  if (href === "/planner/day") return path.startsWith("/planner/day") || path === "/planner" || path.startsWith("/planner/setup") || path.startsWith("/planner/recurring") || path.startsWith("/planner/categories");
  return path === href || path.startsWith(href + "/");
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav className="flex flex-col gap-3" aria-label="Main">
      {NAV_GROUPS.map((g, i) => (
        <div key={i} className="flex flex-col gap-0.5">
          {g.label && <div className="px-3 pb-0.5 text-[10px] font-semibold tracking-wider text-muted-foreground/70 uppercase">{g.label}</div>}
          {g.items.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              aria-current={isActive(path, href) ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-foreground",
                isActive(path, href) && "bg-sidebar-accent font-medium text-sidebar-accent-foreground [&>svg]:text-primary",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              {label}
            </Link>
          ))}
        </div>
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

export function AppShell({ children, tz, infoPanel }: { children: React.ReactNode; tz: string; infoPanel: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState(infoPanel);
  const togglePanel = () => {
    setPanel((p) => !p);
    void savePreferences({ info_panel: !panel });
  };

  return (
    <div className={cn("min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]", panel && "2xl:grid-cols-[15rem_minmax(0,1fr)_19rem]")}>
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-4 border-r bg-sidebar px-3 py-5 lg:flex">
        <Brand />
        <QuickAdd variant="sidebar" tz={tz} />
        <div className="-mx-1 flex-1 overflow-y-auto px-1">
          <NavLinks />
        </div>
        <div className="space-y-2 px-1">
          <SaveIndicator />
          <div className="flex items-center justify-between gap-2">
            <ThemeToggle />
            <button type="button" onClick={togglePanel} className="hidden rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground 2xl:inline-flex" aria-label={panel ? "Hide today panel" : "Show today panel"} title={panel ? "Hide today panel" : "Show today panel"}>
              {panel ? <PanelRightClose className="size-4" /> : <PanelRightOpen className="size-4" />}
            </button>
            <form action={signOut}>
              <button type="submit" className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
                <LogOut className="size-4" aria-hidden /> Sign out
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b bg-background/90 px-4 py-3 backdrop-blur lg:hidden">
        <Brand />
        <div className="flex items-center gap-2">
          <SaveIndicator compact />
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl min-w-0 px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pb-12">{children}</main>

      {panel && (
        <aside className="sticky top-0 hidden h-dvh overflow-y-auto border-l bg-card/40 px-4 py-5 2xl:block" aria-label="Today">
          <InfoPanel tz={tz} />
        </aside>
      )}

      {/* Mobile bottom navigation */}
      <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 items-center border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {NAV.filter((n) => MOBILE_PRIMARY.includes(n.href)).map(({ href, icon: Icon }) => (
          <Link key={href} href={href} aria-current={isActive(path, href) ? "page" : undefined}
            className={cn("flex flex-col items-center gap-1 py-2.5 text-[11px] text-muted-foreground", isActive(path, href) && "text-foreground")}>
            <Icon className="size-5" aria-hidden />
            {href === "/dashboard" ? "Home" : "Planner"}
          </Link>
        ))}
        <div className="flex justify-center"><QuickAdd variant="fab" tz={tz} /></div>
        {NAV.filter((n) => n.href === "/sessions").map(({ href, icon: Icon }) => (
          <Link key={href} href={href} aria-current={isActive(path, href) ? "page" : undefined}
            className={cn("flex flex-col items-center gap-1 py-2.5 text-[11px] text-muted-foreground", isActive(path, href) && "text-foreground")}>
            <Icon className="size-5" aria-hidden />
            Sessions
          </Link>
        ))}
        <button type="button" onClick={() => setOpen(true)} className="flex flex-col items-center gap-1 py-2.5 text-[11px] text-muted-foreground">
          <Menu className="size-5" aria-hidden />
          More
        </button>
      </nav>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-72 overflow-y-auto p-4">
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
