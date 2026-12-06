"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { ClientPage } from "@/components/client-page";
import { PageHeader, Section } from "@/components/page";
import { Button } from "@/components/ui/button";
import { DeleteButton } from "@/components/delete-button";
import { NativeSelect, TextInput } from "@/components/form-controls";
import { deleteCategory, saveCategory } from "@/app/actions/planner";
import { getCategories } from "@/lib/data";
import { CATEGORY_GROUP_COLOR, CATEGORY_GROUPS, CATEGORY_SWATCHES } from "@/lib/domain";
import { cn } from "@/lib/utils";
import type { ActivityCategory, CategoryGroup } from "@/lib/types";
import { PlannerLinks } from "../views";

/** One editable row. Every change saves on its own (autosave), with the global saved indicator. */
function CategoryRow({ c }: { c: ActivityCategory }) {
  const [name, setName] = useState(c.name);
  const [target, setTarget] = useState<string>(c.weekly_target_minutes == null ? "" : String(Math.round((c.weekly_target_minutes / 60) * 10) / 10));
  const [, start] = useTransition();
  const save = (patch: Partial<ActivityCategory>) => start(async () => {
    const res = await saveCategory(c.id, { name: c.name, group_key: c.group_key, color: c.color, weekly_target_minutes: c.weekly_target_minutes, protected: c.protected, sort_order: c.sort_order, ...patch });
    if (!res.ok) toast.error(res.error);
  });
  return (
    <li className="flex flex-wrap items-center gap-2 py-2">
      <TextInput aria-label="Category name" className="h-8 w-56" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== c.name && save({ name: name.trim() })} />
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={`Colour for ${c.name}`}>
        {CATEGORY_SWATCHES.map((hex) => (
          <button key={hex} type="button" role="radio" aria-checked={c.color.toLowerCase() === hex} aria-label={hex} onClick={() => save({ color: hex })}
            className={cn("size-5 rounded-md ring-offset-2 ring-offset-background", c.color.toLowerCase() === hex && "ring-2 ring-foreground")} style={{ background: hex }} />
        ))}
      </div>
      <label className="flex items-center gap-1 text-xs text-muted-foreground">
        Weekly target
        <TextInput aria-label={`Weekly target hours for ${c.name}`} type="number" min={0} max={168} step={0.5} className="h-8 w-20" value={target} onChange={(e) => setTarget(e.target.value)}
          onBlur={() => save({ weekly_target_minutes: target === "" ? null : Math.round(Number(target) * 60) })} /> h
      </label>
      <label className="flex items-center gap-1.5 text-xs text-muted-foreground" title="Planned sessions that overlap protected activities show a warning.">
        <input type="checkbox" checked={c.protected} onChange={(e) => save({ protected: e.target.checked })} /> Protected
      </label>
      <span className="ml-auto"><DeleteButton action={() => deleteCategory(c.id)} what={`the category “${c.name}” (its activities stay, uncategorised)`} size="icon-sm" /></span>
    </li>
  );
}

function AddCategory() {
  const [name, setName] = useState("");
  const [group, setGroup] = useState<CategoryGroup>("development");
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-end gap-2">
      <TextInput aria-label="New category name" placeholder="New category, e.g. Statistics course" className="h-9 w-64" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      <NativeSelect aria-label="Group" className="h-9 w-56" value={group} onChange={(e) => setGroup(e.target.value as CategoryGroup)}>
        {CATEGORY_GROUPS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
      </NativeSelect>
      <Button disabled={!name.trim() || pending} onClick={() => start(async () => {
        const res = await saveCategory(null, { name: name.trim(), group_key: group, color: CATEGORY_GROUP_COLOR[group], weekly_target_minutes: null, protected: CATEGORY_GROUPS.find((g) => g.value === group)!.protectedByDefault, sort_order: 1000 });
        if (!res.ok) return void toast.error(res.error);
        toast.success("Category added");
        setName("");
      })}><Plus aria-hidden /> Add</Button>
    </div>
  );
}

async function load() {
  const categories = await getCategories();
  return (
    <div className="space-y-4">
      <PageHeader title="Activity categories" description="Rename, colour-code, set weekly targets (e.g. Dutch 3 h) and choose which categories are protected. Changes save automatically." actions={<PlannerLinks />} />
      <Section title="Add a category"><AddCategory /></Section>
      {CATEGORY_GROUPS.map((g) => {
        const list = categories.filter((c) => c.group_key === g.value);
        if (!list.length) return null;
        return (
          <Section key={g.value} title={g.label}>
            <ul className="divide-y">{list.map((c) => <CategoryRow key={c.id + c.updated_at} c={c} />)}</ul>
          </Section>
        );
      })}
    </div>
  );
}

export default function Page() {
  return <ClientPage load={load} title="Categories" />;
}
