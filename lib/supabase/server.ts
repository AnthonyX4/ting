import "server-only"; // build error if a client component ever imports this file
import { createClient } from "@supabase/supabase-js";

/**
 * The one Supabase client for the whole app. Server code only.
 *
 * It uses the secret key, which maps to Postgres' `service_role` and bypasses
 * row-level security. That's safe because this code never reaches the browser:
 * the env vars have no NEXT_PUBLIC_ prefix, and `server-only` above makes the
 * build fail if a client component imports this module.
 */
function requireEnv(name: "SUPABASE_URL" | "SUPABASE_SECRET_KEY"): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name}. Copy .env.example to .env.local and fill it in.`);
  }
  return value;
}

export function getSupabase() {
  return createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SECRET_KEY"), {
    // No user sessions in this app (single user, no sign-in), so don't store any.
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
