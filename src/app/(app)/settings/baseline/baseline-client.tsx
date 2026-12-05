"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteBaselineItem, saveBaselineItem } from "@/app/actions/settings";
import type { BaselineItem } from "@/lib/types";
import type { BaselineItemInput } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Field, NativeSelect, TextInput } from "@/components/form-controls";

function toInput(b?: BaselineItem): BaselineItemInput {
  return {
    category: b?.category ?? "measurement", label: b?.label ?? "", value_text: b?.value_text ?? "",
    value_min: b?.value_min == null ? null : Number(b.value_min), value_max: b?.value_max == null ? null : Number(b.value_max),
    unit: b?.unit ?? null, period_note: b?.period_note ?? null, sort_order: b?.sort_order ?? 100,
  };
}

export function BaselineEditor({ item }: { item?: BaselineItem }) {
  const router = useRouter();
  const [v, setV] = useState<BaselineItemInput>(toInput(item));
  const [editing, setEditing] = useState(!item);
  const [pending, start] = useTransition();
  const num = (s: string) => (s === "" ? null : Number(s));

  if (!editing && item) {
    return (
      <div className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
        <div className="min-w-0 flex-1">
          <div>{item.label}</div>
          {(item.value_text || item.period_note) && <div className="text-xs text-muted-foreground">{[item.value_text, item.period_note].filter(Boolean).join(" · ")}</div>}
        </div>
        <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>Edit</Button>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Category">
          <NativeSelect value={v.category} onChange={(e) => setV({ ...v, category: e.target.value as BaselineItemInput["category"] })}>
            <option value="measurement">Measurement</option><option value="observation">Observation</option><option value="attempt">Previous attempt</option>
          </NativeSelect>
        </Field>
        <Field label="Label"><TextInput maxLength={200} value={v.label} onChange={(e) => setV({ ...v, label: e.target.value })} /></Field>
        <Field label="Value as reported"><TextInput maxLength={500} value={v.value_text} onChange={(e) => setV({ ...v, value_text: e.target.value })} /></Field>
        <Field label="Period"><TextInput maxLength={200} value={v.period_note ?? ""} onChange={(e) => setV({ ...v, period_note: e.target.value || null })} /></Field>
        <Field label="Min (optional)"><TextInput type="number" value={v.value_min ?? ""} onChange={(e) => setV({ ...v, value_min: num(e.target.value) })} /></Field>
        <Field label="Max (optional)"><TextInput type="number" value={v.value_max ?? ""} onChange={(e) => setV({ ...v, value_max: num(e.target.value) })} /></Field>
      </div>
      <div className="flex gap-2">
        <Button size="sm" disabled={pending || !v.label.trim()} onClick={() => start(async () => {
          const res = await saveBaselineItem(item?.id ?? null, v);
          if (!res.ok) return void toast.error(res.error);
          toast.success("Saved");
          if (item) setEditing(false); else setV(toInput());
          router.refresh();
        })}>Save</Button>
        {item && <Button size="sm" variant="outline" onClick={() => { setV(toInput(item)); setEditing(false); }}>Cancel</Button>}
        {item && <Button size="sm" variant="ghost" disabled={pending} onClick={() => start(async () => {
          const res = await deleteBaselineItem(item.id);
          if (!res.ok) return void toast.error(res.error);
          router.refresh();
        })}>Delete</Button>}
      </div>
    </div>
  );
}
