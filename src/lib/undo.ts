// A small undo stack for reversible changes (planner moves, resizes, status changes, deletions).
// Each change registers how to reverse itself; the toast offers "Undo", and Ctrl/Cmd+Z undoes the latest.

import { toast } from "sonner";

type Entry = { label: string; undo: () => Promise<{ ok: boolean; error?: string }> };
const stack: Entry[] = [];
const MAX = 30;

export function pushUndo(label: string, undo: Entry["undo"]) {
  stack.push({ label, undo });
  if (stack.length > MAX) stack.shift();
  toast.success(label, { action: { label: "Undo", onClick: () => void undoLast() }, duration: 6000 });
}

export async function undoLast(): Promise<boolean> {
  const e = stack.pop();
  if (!e) {
    toast("Nothing to undo");
    return false;
  }
  const res = await e.undo();
  if (res.ok) toast.success(`Undone: ${e.label.toLowerCase()}`);
  else toast.error(res.error ?? "Could not undo");
  return res.ok;
}

export function canUndo() {
  return stack.length > 0;
}
