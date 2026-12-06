"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "../env";
import { clearCache } from "../memo";
import { trackedFetch } from "../save-status";

let client: SupabaseClient | null = null;

/** One Supabase client per browser tab. The session is kept in cookies scoped to this site. */
export function createClient(): SupabaseClient {
  if (client) return client;
  // Local demo mode (`npm run dev:demo`): sample data in the browser, no account, nothing sent anywhere.
  // Both conditions are replaced by constants at build time, so production bundles drop this branch
  // and never contain the demo code.
  if (process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_DEMO === "1") {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (client = (require("../demo/client") as typeof import("../demo/client")).createDemoClient());
  }
  client = createBrowserClient(SUPABASE_URL, SUPABASE_KEY, { global: { fetch: trackedFetch } });
  client.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") clearCache();
  });
  return client;
}
