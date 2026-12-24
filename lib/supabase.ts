import { createClient } from "@supabase/supabase-js";

/** Orbit's server connection to Supabase. It uses the secret key, so never import this in a page. */
export function supabase() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    // Nobody logs in through this connection, so there is no login to remember or refresh.
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
