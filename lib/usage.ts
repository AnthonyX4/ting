import "server-only";
import { getSupabase } from "@/lib/supabase/server";

/**
 * Daily caps on AI calls (SPEC D10). A guard against bugs, such as a loop
 * that keeps calling the model, not a billing system: the OpenAI dashboard's
 * monthly spending limit is the hard backstop.
 */
export const DAILY_LIMITS = {
  generate: 50,
  tutor: 200,
  tts: 500,
  episode: 10, // one per deck per day, plus a few rewrites
} as const;

export type AiEndpoint = keyof typeof DAILY_LIMITS;

export class UsageLimitError extends Error {
  constructor(public readonly endpoint: AiEndpoint) {
    super(`Daily limit reached for ${endpoint} (${DAILY_LIMITS[endpoint]} per day). It resets at midnight.`);
    this.name = "UsageLimitError";
  }
}

/** Count one call to an AI endpoint, or throw UsageLimitError if today's cap is used up. */
export async function consumeUsage(endpoint: AiEndpoint): Promise<number> {
  const { data, error } = await getSupabase().rpc("consume_ai_usage", {
    p_day: localDay(),
    p_endpoint: endpoint,
    p_limit: DAILY_LIMITS[endpoint],
  });
  if (error) throw new Error(`Usage check failed: ${error.message}`);
  if (data === null) throw new UsageLimitError(endpoint); // the SQL function returns null at the cap
  return data as number;
}

/** The date where the app runs (your machine), as YYYY-MM-DD, so caps and episodes reset at local midnight. */
export function localDay(now = new Date()): string {
  return now.toLocaleDateString("en-CA"); // en-CA formats as YYYY-MM-DD
}
