"use client";

// Quick Add (section 4.2): one button, available everywhere, for the most common entries.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck, CalendarPlus, Hourglass, MessageCircleHeart, Plus, Sparkles, Target, Timer, Zap } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ActivityDialog, type DialogTarget } from "@/components/planner/activity-dialog";
import { getActivities, getCategories, getContext, getPreferences, getRules, getSessions } from "@/lib/data";
import { addDays, nowTimeIn, todayIn } from "@/lib/dates";
import { fromWall } from "@/lib/planner/recurrence";
import { cn } from "@/lib/utils";
import type { Activity, ActivityCategory, RecurringRule, UserPreferences } from "@/lib/types";

const ITEMS = [
  { key: "session", label: "Record a session", hint: "Date, times and type; more is optional", icon: Timer, href: "/sessions/new" },
  { key: "urge", label: "Record an urge", hint: "Intensity, trigger, resisted?", icon: Zap, href: "/urges/urge/new" },
  { key: "thought", label: "Record an intrusive thought", hint: "Intensity and context", icon: Sparkles, href: "/urges/thought/new" },
  { key: "checkin", label: "Daily check-in", hint: "About 2–4 minutes", icon: CalendarCheck, href: "/checkin" },
  { key: "outcome", label: "Post-session feelings", hint: "For your latest session", icon: MessageCircleHeart },
  { key: "activity", label: "Add to the schedule", hint: "Opens the activity editor", icon: CalendarPlus },
  { key: "goal", label: "Update a personal goal", hint: "Limits, targets, goal mode", icon: Target, href: "/progress/goals" },
  { key: "delay", label: "Urge delay timer", hint: "Wait it out before deciding", icon: Hourglass, href: "/progress/tools" },
] as const;

export function QuickAdd({ variant, tz }: { variant: "sidebar" | "fab"; tz: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [planner, setPlanner] = useState<{ target: DialogTarget; categories: ActivityCategory[]; prefs: UserPreferences; others: Activity[]; rules: RecurringRule[]; tz: string } | null>(null);

  // Alt+N opens Quick Add from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const choose = async (key: (typeof ITEMS)[number]["key"]) => {
    const item = ITEMS.find((i) => i.key === key)!;
    if ("href" in item && item.href) {
      setOpen(false);
      return router.push(item.href);
    }
    setBusy(true);
    try {
      if (key === "outcome") {
        const { today } = await getContext();
        const recent = await getSessions({ from: addDays(today, -14), to: today });
        setOpen(false);
        const pending = recent.find((s) => !s.outcome);
        if (pending) return router.push(`/sessions/outcome?id=${pending.id}`);
        if (recent[0]) {
          toast("Your recent sessions all have a questionnaire. Opening the latest one to edit.");
          return router.push(`/sessions/outcome?id=${recent[0].id}`);
        }
        toast("No sessions in the last two weeks. Record a session first.");
        return router.push("/sessions/new");
      }
      if (key === "activity") {
        const [{ tz: zone }, categories, prefs, rules] = await Promise.all([getContext(), getCategories(), getPreferences(), getRules()]);
        const today = todayIn(zone);
        const now = nowTimeIn(zone);
        const h = Math.min(22, Number(now.slice(0, 2)) + 1);
        const startLocal = `${today}T${String(h).padStart(2, "0")}:00`;
        const endLocal = `${today}T${String(h + 1).padStart(2, "0")}:00`;
        const others = await getActivities({ fromIso: fromWall(`${today}T00:00`, zone), toIso: fromWall(`${addDays(today, 2)}T00:00`, zone) });
        setOpen(false);
        setPlanner({ target: { mode: "create", startLocal, endLocal }, categories, prefs, others: others.filter((a) => !a.hidden), rules, tz: zone });
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not open");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {variant === "sidebar" ? (
        <button type="button" onClick={() => setOpen(true)} className="mx-1 flex items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90" title="Quick add (Alt+N)">
          <Plus className="size-4" aria-hidden /> Quick add
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} aria-label="Quick add" className="-mt-5 flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background">
          <Plus className="size-6" aria-hidden />
        </button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Quick add</DialogTitle>
            <DialogDescription>Short forms with only the essentials; expand “More details” when you want to add more.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 sm:grid-cols-2">
            {ITEMS.map(({ key, label, hint, icon: Icon }) => (
              <button key={key} type="button" disabled={busy} onClick={() => void choose(key)}
                className={cn("flex items-start gap-3 rounded-lg border p-3 text-left hover:bg-muted disabled:opacity-60")}>
                <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span>
                  <span className="block text-sm font-medium">{label}</span>
                  <span className="block text-xs text-muted-foreground">{hint}</span>
                </span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {planner && (
        <ActivityDialog target={planner.target} onClose={() => setPlanner(null)} categories={planner.categories} prefs={planner.prefs} tz={planner.tz ?? tz} others={planner.others} rules={planner.rules} />
      )}
    </>
  );
}
