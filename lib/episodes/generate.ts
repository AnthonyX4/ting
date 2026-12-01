import "server-only";
import { generateText, NoObjectGeneratedError, Output } from "ai";
import { TEXT_MODEL } from "@/lib/ai";
import { warmAudio } from "@/lib/audio/service";
import { sentencePinyin } from "@/lib/dictionary/lookup";
import { consumeUsage, localDay } from "@/lib/usage";
import { buildEpisode, speakableLines } from "./build";
import { buildEpisodePrompt, EPISODE_INSTRUCTIONS } from "./prompt";
import { EpisodeDraft, SPEAKER_VOICES, SPEAKERS, type Episode, type FocusWord } from "./schema";
import { endOfLocalDay, pickFocusWords } from "./select";
import { getLevel, getWordsWithCards, saveEpisode } from "./store";

/** Thrown when there are no words to build an episode from. */
export class NoWordsError extends Error {
  constructor() {
    super("Add some words first: the episode is built from the words you're studying.");
    this.name = "NoWordsError";
  }
}

/** Today's focus words (shown before an episode exists). */
export async function getFocusWords(now = new Date()): Promise<FocusWord[]> {
  return pickFocusWords(await getWordsWithCards(), endOfLocalDay(now));
}

/**
 * Today's episode, step by step:
 *   1. pick the focus words (due today + a couple of new ones)
 *   2. count the call against today's cap
 *   3. ask the model for a dialogue + quiz as JSON matching EpisodeDraft
 *   4. pinyin for every line from CC-CEDICT, focus words found in each line
 *   5. save it as today's episode (replacing an earlier one)
 */
export async function createEpisode(now = new Date()): Promise<Episode> {
  const [words, level] = await Promise.all([getFocusWords(now), getLevel()]);
  if (words.length === 0) throw new NoWordsError();

  await consumeUsage("episode");
  const draft = await askModel(buildEpisodePrompt(words, level));

  const lines = speakableLines(draft);
  if (lines.length === 0) throw new Error("The model returned no usable lines. Try again.");
  const pinyin = await sentencePinyin(lines.map((l) => l.hanzi));

  const episode = buildEpisode({ day: localDay(now), draft, lines, pinyin, words });
  await saveEpisode(episode);
  return episode;
}

/** Structured output; if the reply doesn't match the schema, try once more (as in Add words). */
async function askModel(prompt: string): Promise<EpisodeDraft> {
  const request = {
    model: TEXT_MODEL,
    instructions: EPISODE_INSTRUCTIONS,
    prompt,
    output: Output.object({ schema: EpisodeDraft }),
  };
  try {
    return (await generateText(request)).output;
  } catch (error) {
    if (!NoObjectGeneratedError.isInstance(error)) throw error;
    return (await generateText(request)).output;
  }
}

/** Make every line's audio ahead of time, each speaker in their own voice. Stops at the TTS cap. */
export async function warmEpisodeAudio(episode: Episode): Promise<void> {
  for (const speaker of SPEAKERS) {
    const texts = episode.lines.filter((l) => l.speaker === speaker).map((l) => l.hanzi);
    await warmAudio(texts, SPEAKER_VOICES[speaker]); // logs failures, never throws
  }
}
