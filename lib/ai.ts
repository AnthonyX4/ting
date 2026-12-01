import "server-only";
import { openai } from "@ai-sdk/openai";

/**
 * The models the app uses, in one place. All model calls go through the
 * Vercel AI SDK, so switching provider means changing this file.
 * The OpenAI provider reads OPENAI_API_KEY from .env.local (server only).
 */
export const TEXT_MODEL = openai("gpt-6-luna");
