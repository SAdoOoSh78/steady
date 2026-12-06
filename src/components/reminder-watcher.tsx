"use client";

// Discreet reminders. They fire while the app is open (or installed and recently
// used): a system notification if permission was granted, otherwise an in-app toast.
// Notification text is neutral — never anything explicit. Planned sessions are never
// extended automatically; these reminders only tell you the time.

import { useEffect } from "react";
import { toast } from "sonner";
import { REMINDER_TYPES } from "@/lib/domain";
import { addMinutesIso } from "@/lib/planner/recurrence";
import type { ActivityReminders, Reminder } from "@/lib/types";

export interface PlannedReminder {
  id: string;
  start: string;
  end: string;
  max: number | null;
  reminders: ActivityReminders;
}

function nowParts(tz: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const wd = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday"));
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}`, weekday: wd };
}

function notify(key: string, text: string) {
  if (localStorage.getItem(key)) return;
  localStorage.setItem(key, "1");
  if (typeof Notification !== "undefined" && Notification.permission === "granted") new Notification("Steady", { body: text, tag: key, silent: false });
  else toast(text, { duration: 15000 });
}

export function ReminderWatcher({ reminders, planned, timezone, checkinDone, discreet }: { reminders: Reminder[]; planned: PlannedReminder[]; timezone: string; checkinDone: boolean; discreet: boolean }) {
  useEffect(() => {
    if (!reminders.length && !planned.length) return;
    const tick = () => {
      const { date, time, weekday } = nowParts(timezone);
      for (const r of reminders) {
        if (!r.weekdays.includes(weekday)) continue;
        const due = r.reminder_time.slice(0, 5);
        // Fire once per day, any time within 10 minutes after the due time.
        const [h, m] = due.split(":").map(Number);
        const [nh, nm] = time.split(":").map(Number);
        const diff = nh * 60 + nm - (h * 60 + m);
        if (diff < 0 || diff > 10) continue;
        if (r.reminder_type === "daily_checkin" && checkinDone) continue;
        notify(`steady-reminder:${r.reminder_type}:${date}`, r.label || REMINDER_TYPES.find((t) => t.value === r.reminder_type)?.defaultText || "Reminder");
      }
      // Planned-session reminders: before start, intended stop, final stop, post-session check-in.
      const now = Date.now();
      for (const p of planned) {
        const events: [string, string | null, string][] = [
          ["pre", p.reminders.pre != null ? addMinutesIso(p.start, -p.reminders.pre) : null, discreet ? "Planned block starts soon" : `Planned session starts in ${p.reminders.pre} min`],
          ["stop", p.reminders.intendedStop ? p.end : null, discreet ? "Planned end time" : "Intended stopping time reached"],
          ["final", p.reminders.finalStop && p.max ? addMinutesIso(p.start, p.max) : null, discreet ? "Final end time" : "Final stopping time (maximum) reached"],
          ["post", p.reminders.post != null ? addMinutesIso(p.end, p.reminders.post) : null, discreet ? "Time for a short check-in" : "Post-session check-in"],
        ];
        for (const [kind, at, text] of events) {
          if (!at) continue;
          const diff = now - new Date(at).getTime();
          if (diff >= 0 && diff <= 10 * 60_000) notify(`steady-planned:${p.id}:${kind}`, text);
        }
      }
    };
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, [reminders, planned, timezone, checkinDone, discreet]);

  return null;
}
