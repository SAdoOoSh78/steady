"use client";

import { useState, useTransition } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { ClientPage } from "@/components/client-page";
import { EmptyState, PageHeader, Section } from "@/components/page";
import { Button } from "@/components/ui/button";
import { DeleteButton } from "@/components/delete-button";
import { TextArea, TextInput } from "@/components/form-controls";
import { deleteTemplate, duplicateTemplate, renameTemplate, saveTemplate } from "@/app/actions/templates";
import { getTemplates } from "@/lib/data";
import type { Template, TemplateKind } from "@/lib/types";

const KINDS: { kind: TemplateKind; label: string; where: string }[] = [
  { kind: "session", label: "Session templates", where: "Record a session → Apply a template" },
  { kind: "checkin", label: "Daily check-in templates", where: "Daily check-in → Apply a template (routine fields only)" },
  { kind: "assessment", label: "Assessment templates", where: "Any questionnaire → Apply a template" },
  { kind: "activity", label: "Activity templates", where: "Planner (recurring activities are managed under Recurring)" },
  { kind: "goal", label: "Goal templates", where: "Goals → Apply a template" },
];

function ValueEditor({ t }: { t: Template }) {
  const [draft, setDraft] = useState<Record<string, unknown>>(t.payload);
  const [json, setJson] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const save = () => start(async () => {
    const out: Record<string, unknown> = { ...draft };
    for (const [k, v] of Object.entries(json)) {
      try { out[k] = JSON.parse(v); } catch { return void toast.error(`“${k}” is not valid`); }
    }
    const res = await saveTemplate(t.id, { kind: t.kind, name: t.name, payload: out, sort_order: t.sort_order });
    if (!res.ok) return void toast.error(res.error);
    toast.success("Template updated");
  });
  return (
    <div className="space-y-2 border-t pt-3">
      {Object.entries(t.payload).map(([k, v]) => (
        <label key={k} className="grid items-center gap-2 text-xs sm:grid-cols-[12rem_1fr]">
          <span className="text-muted-foreground">{k.replace(/_/g, " ")}</span>
          {typeof v === "boolean" ? (
            <input type="checkbox" checked={!!draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.checked })} />
          ) : typeof v === "number" || v === null ? (
            <TextInput className="h-8 w-32" value={draft[k] == null ? "" : String(draft[k])}
              onChange={(e) => setDraft({ ...draft, [k]: e.target.value === "" ? null : Number.isNaN(Number(e.target.value)) ? e.target.value : Number(e.target.value) })} />
          ) : typeof v === "string" ? (
            <TextInput className="h-8" value={String(draft[k] ?? "")} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
          ) : (
            <TextArea rows={2} className="font-mono text-xs" defaultValue={JSON.stringify(v)} onChange={(e) => setJson({ ...json, [k]: e.target.value })} />
          )}
        </label>
      ))}
      <Button size="sm" disabled={pending} onClick={save}>{pending ? "Saving…" : "Save values"}</Button>
    </div>
  );
}

function TemplateRow({ t }: { t: Template }) {
  const [name, setName] = useState(t.name);
  const [, start] = useTransition();
  return (
    <li className="py-2.5">
      <details>
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2">
          <TextInput aria-label="Template name" className="h-8 w-60" value={name} maxLength={80} onClick={(e) => e.preventDefault()} onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name !== t.name && start(async () => { const r = await renameTemplate(t.id, name.trim()); if (!r.ok) toast.error(r.error); })} />
          <span className="text-xs text-muted-foreground">{Object.keys(t.payload).length} saved field(s) · edit values ▾</span>
          <span className="ml-auto flex gap-1">
            <Button size="sm" variant="ghost" onClick={(e) => { e.preventDefault(); start(async () => { const r = await duplicateTemplate(t.id); if (!r.ok) toast.error(r.error); else toast.success("Duplicated"); }); }}><Copy aria-hidden /> Duplicate</Button>
            <DeleteButton action={() => deleteTemplate(t.id)} what={`the template “${t.name}”`} size="icon-sm" />
          </span>
        </summary>
        <div className="mt-3"><ValueEditor t={t} /></div>
      </details>
    </li>
  );
}

async function load() {
  const templates = await getTemplates();
  return (
    <div className="space-y-4">
      <PageHeader title="Templates" description="Reusable starting points. Create them with “Save as template” on a form; rename, duplicate, edit or delete them here." />
      {KINDS.map((k) => {
        const list = templates.filter((t) => t.kind === k.kind);
        return (
          <Section key={k.kind} title={k.label} description={`Used in: ${k.where}.`}>
            {list.length ? <ul className="divide-y">{list.map((t) => <TemplateRow key={t.id + t.name} t={t} />)}</ul> : <EmptyState title="None yet" description="Use “Save as template” on the matching form." />}
          </Section>
        );
      })}
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title="Templates" />;
}
