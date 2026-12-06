// Reusable templates for sessions, check-ins, assessments, activities and goals (section 4.5).

import { z } from "zod";
import { refreshData } from "@/lib/refresh";
import { getUser } from "@/lib/data";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { templateSchema, type TemplateInput } from "@/lib/validation";

const uuid = z.uuid();

export async function saveTemplate(id: string | null, input: TemplateInput): Promise<ActionResult<{ id: string }>> {
  try {
    const v = templateSchema.parse(input);
    const { supabase } = await getUser();
    const res = id
      ? await supabase.from("st_templates").update(v).eq("id", uuid.parse(id)).select("id").single()
      : await supabase.from("st_templates").insert(v).select("id").single();
    if (res.error) throw new Error(res.error.message);
    refreshData();
    return ok({ id: res.data.id as string });
  } catch (e) {
    return fail(e);
  }
}

export async function renameTemplate(id: string, name: string): Promise<ActionResult<undefined>> {
  try {
    const n = templateSchema.shape.name.parse(name);
    const { supabase } = await getUser();
    const { error } = await supabase.from("st_templates").update({ name: n }).eq("id", uuid.parse(id));
    if (error) throw new Error(error.message);
    refreshData();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}

export async function duplicateTemplate(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    const { supabase } = await getUser();
    const cur = await supabase.from("st_templates").select("kind, name, payload, sort_order").eq("id", uuid.parse(id)).single();
    if (cur.error) throw new Error(cur.error.message);
    return saveTemplate(null, { ...cur.data, name: `${cur.data.name} (copy)`.slice(0, 80) } as TemplateInput);
  } catch (e) {
    return fail(e);
  }
}

export async function deleteTemplate(id: string): Promise<ActionResult<undefined>> {
  try {
    const { supabase } = await getUser();
    const { error } = await supabase.from("st_templates").delete().eq("id", uuid.parse(id));
    if (error) throw new Error(error.message);
    refreshData();
    return ok(undefined);
  } catch (e) {
    return fail(e);
  }
}
