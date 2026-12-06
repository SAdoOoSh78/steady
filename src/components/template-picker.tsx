"use client";

// Apply a saved template to a form, or save the current form as a new template.

import Link from "next/link";
import { useState, useTransition } from "react";
import { BookmarkPlus, LayoutTemplate } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { NativeSelect, TextInput } from "@/components/form-controls";
import { saveTemplate } from "@/app/actions/templates";
import type { Template, TemplateKind } from "@/lib/types";

export function TemplatePicker({ kind, templates, onApply, current, extra }: {
  kind: TemplateKind;
  templates: Template[];
  onApply: (payload: Record<string, unknown>) => void;
  /** Returns the payload to store when saving the current form as a template. */
  current: () => Record<string, unknown>;
  extra?: React.ReactNode;
}) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [pending, start] = useTransition();
  const mine = templates.filter((t) => t.kind === kind);
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed px-3 py-2 text-sm">
      <LayoutTemplate className="size-4 text-muted-foreground" aria-hidden />
      {mine.length > 0 ? (
        <NativeSelect aria-label="Apply a template" className="h-8 w-56" value="" onChange={(e) => {
          const t = mine.find((x) => x.id === e.target.value);
          if (t) { onApply(t.payload); toast.success(`Template “${t.name}” applied`); }
        }}>
          <option value="">Apply a template…</option>
          {mine.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </NativeSelect>
      ) : <span className="text-muted-foreground">No templates yet.</span>}
      {extra}
      {naming ? (
        <span className="flex items-center gap-1">
          <TextInput aria-label="Template name" className="h-8 w-44" placeholder="Template name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} autoFocus />
          <Button size="sm" type="button" disabled={!name.trim() || pending} onClick={() => start(async () => {
            const res = await saveTemplate(null, { kind, name: name.trim(), payload: current(), sort_order: mine.length * 10 });
            if (!res.ok) return void toast.error(res.error);
            toast.success("Template saved");
            setNaming(false);
            setName("");
          })}>Save</Button>
          <Button size="sm" type="button" variant="ghost" onClick={() => setNaming(false)}>Cancel</Button>
        </span>
      ) : (
        <Button size="sm" type="button" variant="ghost" onClick={() => setNaming(true)}><BookmarkPlus aria-hidden /> Save as template</Button>
      )}
      <Link href="/settings/templates" className="ml-auto text-xs text-muted-foreground hover:underline">Manage</Link>
    </div>
  );
}
