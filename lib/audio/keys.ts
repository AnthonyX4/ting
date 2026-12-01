import { createHash } from "node:crypto";
import { toCanonical } from "@/lib/dictionary/pinyin";
import type { CedictEntry } from "@/lib/dictionary/types";

/**
 * Pure helpers for the audio cache (no network, no database).
 */

/** The TTS settings. Every one of them is part of the cache key, so changing any makes fresh audio. */
export const TTS = {
  model: "gpt-4o-mini-tts", // shuts down Jan 6, 2027 (SPEC D12)
  voice: "cedar", // picked in the step 1 tone test
  instructions:
    "Speak Standard Mandarin Chinese (Putonghua) like a native speaker recording a dictionary entry. " +
    "Say only the given text, clearly and slightly slowly, with careful, accurate tones.",
} as const;

/**
 * Voices for TTS. cedar is the default (step 1 tone test); marin is the second
 * speaker in listening episodes, so a dialogue's two people sound different.
 */
export const VOICES = ["cedar", "marin"] as const;
export type Voice = (typeof VOICES)[number];

export function isVoice(value: string): value is Voice {
  return (VOICES as readonly string[]).includes(value);
}

/** Native-speaker recordings of HSK words by Yue Tan (audio-cmn, CC BY-SA). */
export const NATIVE_BASE_URL = "https://raw.githubusercontent.com/hugolpz/audio-cmn/master/64k/hsk/";

export const MAX_TEXT_LENGTH = 60; // a word or a short example sentence

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function ttsKey(text: string, voice: Voice = TTS.voice): string {
  return sha256(`tts|${TTS.model}|${voice}|${TTS.instructions}|${text}`);
}

export function nativeKey(text: string): string {
  return sha256(`native|audio-cmn|${text}`);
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
