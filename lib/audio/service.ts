import "server-only";
import { generateSpeech } from "ai";
import { SPEECH_MODEL } from "@/lib/ai";
import { lookupEntries } from "@/lib/dictionary/lookup";
import { consumeUsage, UsageLimitError } from "@/lib/usage";
import { hasSingleReading, isSpeakable, nativeKey, nativeUrl, TTS, ttsKey, type Voice } from "./keys";
import { findAsset, readAsset, saveAsset, type AudioSource } from "./store";

/**
 * Audio for a word or sentence, generated once and cached forever (SPEC D7):
 *   1. cached? → read it from Storage (free, fast)
 *   2. a native-speaker recording exists and the word has one reading? → download, cache
 *   3. otherwise → TTS in the given voice (counts against the daily "tts" cap), cache
 */

export type Audio = { bytes: Uint8Array; source: AudioSource };

export async function getAudio(text: string, voice: Voice = TTS.voice): Promise<Audio> {
  const clean = text.trim();
  if (!isSpeakable(clean)) throw new Error("Nothing to say: the text needs Chinese characters and at most 60 characters.");

  const cached = await findAsset([nativeKey(clean), ttsKey(clean, voice)]); // native wins if both exist
  if (cached) return { bytes: await readAsset(cached), source: cached.source };

  const recording = await fetchNativeRecording(clean);
  if (recording) {
    await saveAsset(nativeKey(clean), clean, "native", recording);
    return { bytes: recording, source: "native" };
  }

  await consumeUsage("tts");
  const { audio } = await generateSpeech({
    model: SPEECH_MODEL,
    text: clean,
    voice,
    instructions: TTS.instructions,
    outputFormat: "mp3",
  });
  await saveAsset(ttsKey(clean, voice), clean, "tts", audio.uint8Array);
  return { bytes: audio.uint8Array, source: "tts" };
}

/** Native recording for a single-reading dictionary word, or null (sentences never match). */
async function fetchNativeRecording(text: string): Promise<Uint8Array | null> {
  const dictionary = await lookupEntries([text]);
  if (!hasSingleReading(dictionary.get(text) ?? [])) return null;
  try {
    const response = await fetch(nativeUrl(text), { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null; // most words have no recording: fall back to TTS
    return new Uint8Array(await response.arrayBuffer());
  } catch {
    return null; // network trouble: TTS still works
  }
}

/** Make audio ahead of time (after saving words), one at a time. Stops at the daily cap. */
export async function warmAudio(texts: readonly string[], voice: Voice = TTS.voice): Promise<void> {
  for (const text of new Set(texts.map((t) => t.trim()).filter(isSpeakable))) {
    try {
      await getAudio(text, voice);
    } catch (error) {
      console.error(`Audio for "${text}" failed:`, error);
      if (error instanceof UsageLimitError) return;
    }
  }
}
