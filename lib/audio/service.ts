import "server-only";
import { generateSpeech } from "ai";
import { SPEECH_MODEL, TTS_PROVIDER } from "@/lib/ai";
import { lookupEntries } from "@/lib/dictionary/lookup";
import { consumeUsage, UsageLimitError } from "@/lib/usage";
import {
  DIALOGUE_STYLE,
  dialogueKey,
  hasSingleReading,
  isSpeakable,
  mimeType,
  nativeKey,
  nativeUrl,
  TTS_INSTRUCTIONS,
  TTS_PROVIDER_NAMES,
  TTS_PROVIDERS,
  ttsKey,
  VOICE_ROLES,
  type DialogueTurn,
  type VoiceRole,
} from "./keys";
import { findAsset, readAsset, saveAsset, type AudioSource } from "./store";

/**
 * Audio for a word or sentence, generated once and cached forever (SPEC D7):
 *   1. cached? → read it from Storage (free, fast)
 *   2. a native-speaker recording exists and the word has one reading? → download, cache
 *   3. otherwise → TTS with the active provider, in the main or second voice
 *      (counts against the daily "tts" cap), cache
 * Audio made earlier with another provider still counts as cached, so switching
 * provider only changes the voice of text that has no audio yet.
 */

export type Audio = { bytes: Uint8Array; source: AudioSource; mime: string };

export async function getAudio(text: string, role: VoiceRole = "main"): Promise<Audio> {
  const clean = text.trim();
  if (!isSpeakable(clean)) throw new Error("Nothing to say: the text needs Chinese characters and at most 60 characters.");

  // Preference order: native recording, the active provider, then any other provider.
  const otherProviders = TTS_PROVIDER_NAMES.filter((p) => p !== TTS_PROVIDER);
  const cached = await findAsset([
    nativeKey(clean),
    ttsKey(clean, TTS_PROVIDER, role),
    ...otherProviders.map((p) => ttsKey(clean, p, role)),
  ]);
  if (cached) return { bytes: await readAsset(cached), source: cached.source, mime: mimeType(cached.storage_path) };

  const recording = await fetchNativeRecording(clean);
  if (recording) {
    await saveAsset(nativeKey(clean), clean, "native", recording, "mp3");
    return { bytes: recording, source: "native", mime: mimeType(".mp3") };
  }

  await consumeUsage("tts");
  const { voices, format, language } = TTS_PROVIDERS[TTS_PROVIDER];
  const { audio } = await generateSpeech({
    model: SPEECH_MODEL,
    text: clean,
    voice: voices[role],
    instructions: TTS_INSTRUCTIONS,
    outputFormat: format,
    language,
  });
  await saveAsset(ttsKey(clean, TTS_PROVIDER, role), clean, "tts", audio.uint8Array, format);
  return { bytes: audio.uint8Array, source: "tts", mime: mimeType(`.${format}`) };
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
export async function warmAudio(texts: readonly string[], role: VoiceRole = "main"): Promise<void> {
  for (const text of new Set(texts.map((t) => t.trim()).filter(isSpeakable))) {
    try {
      await getAudio(text, role);
    } catch (error) {
      console.error(`Audio for "${text}" failed:`, error);
      if (error instanceof UsageLimitError) return;
    }
  }
}

/** Thrown when the active TTS provider can't speak a whole dialogue in one request (OpenAI). */
export class DialogueNotSupportedError extends Error {
  constructor() {
    super("This voice provider can't speak a whole dialogue at once; play the lines one by one.");
    this.name = "DialogueNotSupportedError";
  }
}

/**
 * A whole episode dialogue as one audio file (D24), cached like everything else.
 * Gemini's two-speaker mode keeps each speaker's voice the same across the
 * conversation; one request per line lets the voice drift from line to line.
 */
export async function getDialogueAudio(turns: readonly DialogueTurn[]): Promise<Audio> {
  const settings = TTS_PROVIDERS[TTS_PROVIDER];
  if (!settings.dialogue) throw new DialogueNotSupportedError();

  const key = dialogueKey(turns, TTS_PROVIDER);
  const cached = await findAsset([key]);
  if (cached) return { bytes: await readAsset(cached), source: cached.source, mime: mimeType(cached.storage_path) };

  await consumeUsage("tts");
  const { audio } = await generateSpeech({
    model: SPEECH_MODEL,
    text: "", // the turns below are the transcript
    instructions: DIALOGUE_STYLE,
    outputFormat: settings.format,
    language: settings.language,
    providerOptions: {
      google: {
        multiSpeakerVoiceConfig: {
          speakerVoiceConfigs: VOICE_ROLES.map((role) => ({
            speaker: role,
            voiceConfig: { prebuiltVoiceConfig: { voiceName: settings.voices[role] } },
          })),
        },
        turns: turns.map((turn) => ({ text: turn.text, speechMetadata: { speaker: turn.role } })),
      },
    },
  });
  const script = turns.map((t) => t.text).join("\n");
  await saveAsset(key, script, "tts", audio.uint8Array, settings.format);
  return { bytes: audio.uint8Array, source: "tts", mime: mimeType(`.${settings.format}`) };
}
