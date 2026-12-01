import "server-only";
import { openai } from "@ai-sdk/openai";
import { TTS } from "@/lib/audio/keys";

/**
 * The models the app uses, in one place. All model calls go through the
 * Vercel AI SDK, so switching provider means changing this file.
 * The OpenAI provider reads OPENAI_API_KEY from .env.local (server only).
 */
export const TEXT_MODEL = openai("gpt-6-luna");

// gpt-4o-mini-tts shuts down on Jan 6, 2027 (SPEC D12). To switch provider,
// change this line and TTS.model in lib/audio/keys.ts (part of the cache key).
export const SPEECH_MODEL = openai.speech(TTS.model);
