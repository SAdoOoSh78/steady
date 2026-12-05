import { ZodError } from "zod";
import { goTo, RedirectSignal } from "./nav";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

/** Turns thrown errors into a user-readable result. Database details are not leaked beyond the message. */
export function fail(e: unknown): { ok: false; error: string } {
  if (e instanceof ZodError) {
    const first = e.issues[0];
    return { ok: false, error: first ? `${first.path.join(".") || "Input"}: ${first.message}` : "Invalid input" };
  }
  // The session expired while saving: send the user to sign in again.
  if (e instanceof RedirectSignal) {
    goTo(e.path);
    return { ok: false, error: "Please sign in again." };
  }
  if (e instanceof Error) return { ok: false, error: e.message };
  return { ok: false, error: "Something went wrong" };
}
