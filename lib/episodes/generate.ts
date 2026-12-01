import "server-only";
import { generateText, NoObjectGeneratedError, Output } from "ai";
import { TEXT_MODEL } from "@/lib/ai";
import { DialogueNotSupportedError, getDialogueAudio, warmAudio } from "@/lib/audio/service";
import { sentencePinyin } from "@/lib/dictionary/lookup";
import { consumeUsage, localDay } from "@/lib/usage";
import { buildEpisode, dialogueTurns, speakableLines } from "./build";
import { buildEpisodePrompt, EPISODE_INSTRUCTIONS } from "./prompt";
import { EpisodeDraft, SPEAKER_VOICES, SPEAKERS, type Episode } from "./schema";
import { deckChoices, endOfLocalDay, pickEpisodeWords, type DeckChoice, type WordWithCards } from "./select";
import { getDecks, getLastEpisodeTitle, getLevel, getWordsWithCards, saveEpisode } from "./store";

/** Thrown when the chosen deck has no words (or doesn't exist). */
export class NoWordsError extends Error {
  constructor() {
    super("This deck has no words yet. Add some words to it first.");
    this.name = "NoWordsError";
  }
}

/** What the Listening page needs before an episode exists: the decks to pick from and the default one. */
export async function getListeningChoices(now = new Date()): Promise<{ decks: DeckChoice[]; words: WordWithCards[] }> {
  const [decks, words] = await Promise.all([getDecks(), getWordsWithCards()]);
  return { decks: deckChoices(decks, words, endOfLocalDay(now)), words };
}

/**
 * A deck's episode for today, step by step (SPEC D23):
 *   1. pick the words: the deck's words (due first) + up to 2 due words from other decks
 *   2. count the call against today's cap
 *   3. ask the model for a dialogue + quiz as JSON matching EpisodeDraft, with the deck as the topic
 *      and the deck's previous episode title (so a new one is a different scene)
 *   4. pinyin for every line from CC-CEDICT, focus words found in each line
 *   5. save it as today's episode for this deck (replacing an earlier one)
 */
export async function createEpisode(deckId: number, now = new Date()): Promise<Episode> {
  const [{ decks, words }, level, previousTitle] = await Promise.all([
    getListeningChoices(now),
    getLevel(),
    getLastEpisodeTitle(deckId),
  ]);
  const deck = decks.find((d) => d.id === deckId);
  if (!deck) throw new NoWordsError();
  const focus = pickEpisodeWords(deckId, words, endOfLocalDay(now));

  await consumeUsage("episode");
  const draft = await askModel(buildEpisodePrompt({ deckName: deck.name, words: focus, level, previousTitle }));

  const lines = speakableLines(draft);
  if (lines.length === 0) throw new Error("The model returned no usable lines. Try again.");
  const pinyin = await sentencePinyin(lines.map((l) => l.hanzi));

  const episode = buildEpisode({ day: localDay(now), deckId, draft, lines, pinyin, words: focus });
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

/**
 * Make the episode's audio ahead of time, so "Play all" doesn't wait: first the whole
 * dialogue in one request (Gemini only, D24), then each line in its speaker's voice
 * for the per-line play buttons. Failures (e.g. the per-minute limit) are only logged;
 * anything missing is made when you press play.
 */
export async function warmEpisodeAudio(episode: Episode): Promise<void> {
  try {
    await getDialogueAudio(dialogueTurns(episode.lines));
  } catch (error) {
    if (!(error instanceof DialogueNotSupportedError)) console.error("Dialogue audio failed:", error);
  }
  for (const speaker of SPEAKERS) {
    const texts = episode.lines.filter((l) => l.speaker === speaker).map((l) => l.hanzi);
    await warmAudio(texts, SPEAKER_VOICES[speaker]); // logs failures, never throws
  }
}
