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
  client = createBrowserClient(SUPABASE_URL, SUPABASE_KEY, { global: { fetch: trackedFetch } });
  client.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") clearCache();
  });
  return client;
}
