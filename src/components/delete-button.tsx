"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ActionResult } from "@/lib/action-result";
import { pushUndo } from "@/lib/undo";

/** Delete with an in-page confirmation dialog (no browser confirm()). */
export function DeleteButton({ action, redirectTo, what = "this record", size = "sm", undo, label = "Delete" }: {
  action: () => Promise<ActionResult<undefined>>;
  redirectTo?: string;
  what?: string;
  size?: "sm" | "default" | "icon-sm" | "xs";
  /** Reverses the deletion; the confirmation toast then offers Undo. */
  undo?: () => Promise<ActionResult<undefined>>;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <>
      <Button type="button" variant="ghost" size={size} onClick={() => setOpen(true)} aria-label={`Delete ${what}`}>
        <Trash2 aria-hidden />
        {size !== "icon-sm" && label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {what}?</DialogTitle>
            <DialogDescription>{undo ? "It is removed straight away; you can undo this for a few seconds afterwards." : "This permanently removes it. It cannot be undone."}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await action();
                  if (!res.ok) return void toast.error(res.error);
                  if (undo) pushUndo(`Deleted ${what}`, undo);
                  else toast.success("Deleted");
                  setOpen(false);
                  if (redirectTo) router.push(redirectTo);
                  else router.refresh();
                })
              }
            >
              {pending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
