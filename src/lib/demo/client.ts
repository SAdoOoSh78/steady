// Supabase client for the local demo backend (development only; see ../supabase/client.ts).
import { createClient as createPlainClient, type SupabaseClient } from "@supabase/supabase-js";
import { trackWrites } from "../save-status";
import { demoFetch } from "./backend";
import { DEMO_USER_ID } from "./seed";

export function createDemoClient(): SupabaseClient {
  const c = createPlainClient("http://demo.local", "demo", {
    global: { fetch: trackWrites(demoFetch) },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const user = { id: DEMO_USER_ID, email: "demo@example.invalid", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: new Date(0).toISOString() };
  const session = { access_token: "demo", refresh_token: "demo", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user };
  const auth = c.auth as unknown as Record<string, unknown>;
  auth.getUser = async () => ({ data: { user }, error: null });
  auth.getSession = async () => ({ data: { session }, error: null });
  auth.signInWithPassword = async () => ({ data: { user, session }, error: null });
  auth.signOut = async () => ({ error: null });
  return c;
}
