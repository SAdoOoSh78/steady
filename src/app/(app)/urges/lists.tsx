"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Pencil, Search } from "lucide-react";
import { formatTimestamp } from "@/lib/dates";
import { TRIGGER_LABEL, TRIGGERS } from "@/lib/domain";
import { EmptyState, LinkButton } from "@/components/page";
import { DeleteButton } from "@/components/delete-button";
import { deleteRecord, restoreRecord } from "@/app/actions/records";
import { NativeSelect, TextInput } from "@/components/form-controls";
import type { IntrusiveThought, UrgeEvent } from "@/lib/types";

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
      <TextInput aria-label={placeholder} placeholder={placeholder} className="h-9 w-60 pl-8" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function UrgeList({ urges, tz }: { urges: UrgeEvent[]; tz: string }) {
  const [q, setQ] = useState("");
  const [trigger, setTrigger] = useState("");
  const [outcome, setOutcome] = useState("");
  const shown = useMemo(() => urges.filter((u) => {
    if (trigger && !u.trigger_categories.includes(trigger)) return false;
    if (outcome === "consumed" && !u.resulted_in_consumption) return false;
    if (outcome === "resisted" && !u.resisted) return false;
    if (outcome === "redirected" && !u.redirected_attention) return false;
    const n = q.trim().toLowerCase();
    return !n || `${u.notes ?? ""} ${u.emotional_state ?? ""} ${u.trigger_other ?? ""} ${u.trigger_categories.map((t) => TRIGGER_LABEL[t]).join(" ")}`.toLowerCase().includes(n);
  }), [urges, q, trigger, outcome]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Search notes, emotions, triggers" />
        <NativeSelect aria-label="Trigger" className="h-9 w-52" value={trigger} onChange={(e) => setTrigger(e.target.value)}>
          <option value="">All triggers</option>
          {TRIGGERS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </NativeSelect>
        <NativeSelect aria-label="Outcome" className="h-9 w-48" value={outcome} onChange={(e) => setOutcome(e.target.value)}>
          <option value="">All outcomes</option>
          <option value="resisted">Resisted</option>
          <option value="redirected">Attention redirected</option>
          <option value="consumed">Led to consumption</option>
        </NativeSelect>
        <span className="text-xs text-muted-foreground">{shown.length} of {urges.length}</span>
      </div>
      {shown.length ? (
        <ul className="divide-y">
          {shown.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm">
              <span className="tabular">{formatTimestamp(u.occurred_at, tz)}</span>
              <span className="font-medium tabular">{u.intensity}/10</span>
              <span className="text-muted-foreground">{u.trigger_categories.map((t) => TRIGGER_LABEL[t]).join(", ") || "no trigger"}</span>
              <span className="text-xs text-muted-foreground">{u.resulted_in_consumption ? "led to consumption" : u.resisted ? "resisted" : ""}{u.redirected_attention ? " · redirected" : ""}</span>
              <span className="ml-auto flex items-center gap-0.5">
                <Link href={`/urges/urge/view?id=${u.id}`} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted" aria-label="Edit urge"><Pencil className="size-4" /></Link>
                <DeleteButton size="icon-sm" what="urge" action={deleteRecord.bind(null, "urge", u.id)} undo={() => restoreRecord("urge", u as unknown as Record<string, unknown>)} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={urges.length ? "No urges match the filters" : "No urges logged in this period"} action={<LinkButton href="/urges/urge/new" size="sm">Log an urge</LinkButton>} />
      )}
    </div>
  );
}

export function ThoughtList({ thoughts, tz }: { thoughts: IntrusiveThought[]; tz: string }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return thoughts.filter((t) => !n || `${t.context ?? ""} ${t.notes ?? ""}`.toLowerCase().includes(n));
  }, [thoughts, q]);
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2"><SearchBox value={q} onChange={setQ} placeholder="Search context and notes" /><span className="text-xs text-muted-foreground">{shown.length} of {thoughts.length}</span></div>
      {shown.length ? (
        <ul className="divide-y">
          {shown.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm">
              <span className="tabular">{formatTimestamp(t.occurred_at, tz)}</span>
              <span className="font-medium tabular">{t.intensity}/10</span>
              {t.frequency != null && <span className="text-muted-foreground">×{t.frequency}</span>}
              <span className="text-muted-foreground">{t.context ?? ""}</span>
              {t.led_to_urge && <span className="text-xs text-muted-foreground">led to urge</span>}
              <span className="ml-auto flex items-center gap-0.5">
                <Link href={`/urges/thought/view?id=${t.id}`} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted" aria-label="Edit thought"><Pencil className="size-4" /></Link>
                <DeleteButton size="icon-sm" what="thought record" action={deleteRecord.bind(null, "thought", t.id)} undo={() => restoreRecord("thought", t as unknown as Record<string, unknown>)} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={thoughts.length ? "No thought records match" : "No thought records in this period"} action={<LinkButton href="/urges/thought/new" size="sm">Log a thought</LinkButton>} />
      )}
    </div>
  );
}
