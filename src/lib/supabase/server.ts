// The static build has no server: "server" data access runs in the browser with the
// signed-in user's session. Row Level Security still guarantees each user only ever
// reads and writes their own rows.

import { createClient as createBrowserSupabase } from "./client";

export async function createClient() {
  return createBrowserSupabase();
}
