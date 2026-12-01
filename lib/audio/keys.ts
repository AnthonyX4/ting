import { createHash } from "node:crypto";
import { toCanonical } from "@/lib/dictionary/pinyin";
import type { CedictEntry } from "@/lib/dictionary/types";

/**
 * Pure helpers for the audio cache (no network, no database).
 */

/** How every TTS voice is asked to speak. Part of the cache key, so changing it makes fresh audio. */
export const TTS_INSTRUCTIONS =
  "Speak Standard Mandarin Chinese (Putonghua) like a native speaker recording a dictionary entry. " +
  "Say only the given text, clearly and slightly slowly, with careful, accurate tones.";

/**
 * The speech providers. Each has a main voice and a second voice (speaker B in
 * listening episodes, so a dialogue's two people sound different). The active one
 * is chosen by TTS_PROVIDER in .env.local (lib/ai.ts). Model and voice are part of
 * the cache key, so a new provider makes fresh audio; audio already made with the
 * other provider is still found and reused (lib/audio/service.ts).
 */
export const TTS_PROVIDERS = {
  // Step 1 tone test picked cedar. gpt-4o-mini-tts shuts down Jan 6, 2027 (SPEC D12).
  openai: { model: "gpt-4o-mini-tts", voices: { main: "cedar", second: "marin" }, format: "mp3", language: undefined, dialogue: false },
  // Default since step 10: round 2 tone test, Kore clearly better than cedar. Charon is speaker B. Returns WAV, not MP3.
  // language: Mandarin (China); same as the tone test, which reports if Google rejects it.
  // dialogue: can speak a whole two-person dialogue in one request (episode "Play all", D24).
  google: { model: "gemini-3.8-flash-tts", voices: { main: "Kore", second: "Charon" }, format: "wav", language: "cmn-CN", dialogue: true },
} as const;

export type TtsProvider = keyof typeof TTS_PROVIDERS;
export const TTS_PROVIDER_NAMES = Object.keys(TTS_PROVIDERS) as TtsProvider[];

export const VOICE_ROLES = ["main", "second"] as const;
export type VoiceRole = (typeof VOICE_ROLES)[number];

export function isVoiceRole(value: string): value is VoiceRole {
  return (VOICE_ROLES as readonly string[]).includes(value);
}

/**
 * Style for a whole episode dialogue spoken in one request (D24). One request keeps each
 * speaker's voice the same from line to line; separate requests per line drift.
 */
export const DIALOGUE_STYLE =
  "Two people having a natural everyday conversation in Standard Mandarin Chinese (Putonghua). " +
  "Speak clearly and a little slowly for a learner, with careful, accurate tones, " +
  "and keep each speaker's voice the same throughout.";

export type DialogueTurn = { role: VoiceRole; text: string };

/** Native-speaker recordings of HSK words by Yue Tan (audio-cmn, CC BY-SA). */
export const NATIVE_BASE_URL = "https://raw.githubusercontent.com/hugolpz/audio-cmn/master/64k/hsk/";

export const MAX_TEXT_LENGTH = 60; // a word or a short example sentence

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Cache key for TTS audio. Same format since step 5, so existing OpenAI audio keeps its keys. */
export function ttsKey(text: string, provider: TtsProvider = "openai", role: VoiceRole = "main"): string {
  const { model, voices } = TTS_PROVIDERS[provider];
  return sha256(`tts|${model}|${voices[role]}|${TTS_INSTRUCTIONS}|${text}`);
}

/** Cache key for a whole dialogue: provider settings + every turn, so any change makes new audio. */
export function dialogueKey(turns: readonly DialogueTurn[], provider: TtsProvider = "google"): string {
  const { model, voices, language } = TTS_PROVIDERS[provider];
  const script = turns.map((t) => `${t.role}:${t.text}`).join("\n");
  return sha256(`dialogue|${model}|${voices.main}|${voices.second}|${language}|${DIALOGUE_STYLE}|${script}`);
}

export function nativeKey(text: string): string {
  return sha256(`native|audio-cmn|${text}`);
}

/** The MIME type of a stored file, from its extension (mp3 from OpenAI and audio-cmn, wav from Google). */
export function mimeType(storagePath: string): string {
  return storagePath.endsWith(".wav") ? "audio/wav" : "audio/mpeg";
}

export function nativeUrl(text: string): string {
  return NATIVE_BASE_URL + encodeURIComponent(`cmn-${text}.mp3`);
}

/** Something worth speaking: short, and containing at least one Chinese character. */
export function isSpeakable(text: string): boolean {
  return text.length > 0 && text.length <= MAX_TEXT_LENGTH && /[㐀-䶿一-鿿]/.test(text);
}

/**
 * Native recordings are stored by characters only (cmn-行.mp3), so for a word
 * with two readings (行 xíng / háng) we can't know which one was recorded.
 * Use a native file only when CC-CEDICT gives the word exactly one reading
 * (proper nouns ignored); otherwise TTS, which reads it in context.
 */
export function hasSingleReading(entries: readonly CedictEntry[]): boolean {
  const readings = new Set(entries.filter((e) => !/^[A-Z]/.test(e.pinyin)).map((e) => toCanonical(e.pinyin)));
  return readings.size === 1;
}
