// Request de-duplication for the browser build. Replaces React's server-only `cache`:
// identical calls made while one is in flight (or within a few seconds) share one result,
// and every mutation clears the store so the next read is fresh.

type Entry = { at: number; value: Promise<unknown> };

const TTL_MS = 10_000;
const store = new Map<string, Entry>();
let seq = 0;

export function cache<A extends unknown[], R>(fn: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  const id = `f${seq++}`;
  return (...args: A) => {
    const key = `${id}:${JSON.stringify(args)}`;
    const hit = store.get(key);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.value as Promise<R>;
    const value = fn(...args);
    store.set(key, { at: Date.now(), value });
    // Never keep a failure (or a redirect signal) around.
    value.catch(() => store.delete(key));
    return value;
  };
}

export function clearCache() {
  store.clear();
}
