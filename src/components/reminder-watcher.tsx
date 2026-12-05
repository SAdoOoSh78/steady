"use client";

// Discreet reminders. They fire while the app is open (or installed and recently
// used): a system notification if permission was granted, otherwise an in-app toast.
// Notification text is the user's own neutral label — never anything explicit.

import { useEffect } from "react";
import { toast } from "sonner";
import { REMINDER_TYPES } from "@/lib/domain";
import type { Reminder } from "@/lib/types";

function nowParts(tz: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const wd = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday"));
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}`, weekday: wd };
}

export function ReminderWatcher({ reminders, timezone, checkinDone }: { reminders: Reminder[]; timezone: string; checkinDone: boolean }) {
  useEffect(() => {
    if (!reminders.length) return;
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
        const key = `steady-reminder:${r.reminder_type}:${date}`;
        if (localStorage.getItem(key)) continue;
        localStorage.setItem(key, "1");
        const text = r.label || REMINDER_TYPES.find((t) => t.value === r.reminder_type)?.defaultText || "Reminder";
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification("Steady", { body: text, tag: key, silent: false });
        } else {
          toast(text);
        }
      }
    };
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, [reminders, timezone, checkinDone]);

  return null;
}
