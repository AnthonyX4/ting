import "server-only";
import { google } from "@ai-sdk/google";
import { openai } from "@ai-sdk/openai";
import { TTS_PROVIDERS, type TtsProvider } from "@/lib/audio/keys";

/**
 * The models the app uses, in one place. All model calls go through the
 * Vercel AI SDK, so switching provider means changing this file.
 * Keys come from .env.local (server only): OPENAI_API_KEY, and
 * GOOGLE_GENERATIVE_AI_API_KEY when TTS_PROVIDER=google.
 */
export const TEXT_MODEL = openai("gpt-6-luna");

/**
 * Text-to-speech: Google Gemini since step 10 (round 2 tone test: Kore beat cedar).
 * TTS_PROVIDER=openai in .env.local goes back to gpt-4o-mini-tts, which shuts down
 * on Jan 6, 2027 (SPEC D12, D22).
 */
export const TTS_PROVIDER: TtsProvider = process.env.TTS_PROVIDER === "openai" ? "openai" : "google";

export const SPEECH_MODEL =
  TTS_PROVIDER === "google"
    ? google.speech(TTS_PROVIDERS.google.model)
    : openai.speech(TTS_PROVIDERS.openai.model);
