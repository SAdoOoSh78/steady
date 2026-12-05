// After a change is saved, every mounted page reloads its data.
// This replaces Next.js `revalidatePath` / `router.refresh()`, which need a server.

import { useSyncExternalStore } from "react";
import { clearCache } from "./memo";

let version = 0;
const listeners = new Set<() => void>();

export function refreshData() {
  clearCache();
  version++;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** A number that changes every time data is saved. Use it as an effect dependency. */
export function useDataVersion() {
  return useSyncExternalStore(subscribe, () => version, () => 0);
}
