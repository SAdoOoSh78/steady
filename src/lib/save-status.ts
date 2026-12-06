// Global "saving / saved / failed" indicator (section 4.1). Every write to the database
// goes through the Supabase client's fetch, which reports here, so the status is always
// accurate without each form having to remember to update it.

import { useSyncExternalStore } from "react";

export type SaveState = { status: "idle" | "saving" | "saved" | "failed"; at: number; message?: string };

let state: SaveState = { status: "idle", at: 0 };
let inFlight = 0;
const listeners = new Set<() => void>();

function set(next: SaveState) {
  state = next;
  listeners.forEach((l) => l());
}

export function beginSave() {
  inFlight++;
  set({ status: "saving", at: Date.now() });
}

export function endSave(ok: boolean, message?: string) {
  inFlight = Math.max(0, inFlight - 1);
  if (!ok) return set({ status: "failed", at: Date.now(), message });
  if (inFlight === 0) {
    const at = Date.now();
    set({ status: "saved", at });
    // After a few seconds "Saved" settles into the quieter "All changes saved".
    setTimeout(() => { if (state.status === "saved" && state.at === at) set({ status: "idle", at }); }, 4000);
  }
}

export function useSaveState(): SaveState {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => state,
    () => state,
  );
}

/** Wraps a fetch implementation so database writes (not reads, not auth) report to the indicator. */
export function trackWrites(base: typeof fetch): typeof fetch {
  return async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const isWrite = method !== "GET" && method !== "HEAD" && /\/rest\/v1\//.test(url);
    if (!isWrite) return base(input, init);
    beginSave();
    try {
      const res = await base(input, init);
      endSave(res.ok, res.ok ? undefined : `Save failed (${res.status})`);
      return res;
    } catch (e) {
      endSave(false, e instanceof Error ? e.message : "Network error");
      throw e;
    }
  };
}

export const trackedFetch: typeof fetch = trackWrites((input, init) => fetch(input, init));
