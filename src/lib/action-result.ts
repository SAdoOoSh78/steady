import { ZodError } from "zod";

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
  // Re-throw Next.js control-flow (redirect/notFound) so it still works inside actions.
  if (e && typeof e === "object" && "digest" in e && typeof (e as { digest: unknown }).digest === "string" && (e as { digest: string }).digest.startsWith("NEXT_")) throw e;
  if (e instanceof Error) return { ok: false, error: e.message };
  return { ok: false, error: "Something went wrong" };
}
