import { LEVELS, type Level } from "@/lib/words/schema";
import type { FocusWord } from "./schema";

/**
 * The episode prompt (SPEC 8.4). Pure, so the exact text is easy to read and test.
 * The model writes the dialogue and quiz; code adds the pinyin and finds the words in each line.
 */

export const EPISODE_INSTRUCTIONS = `You write short listening dialogues for an English speaker who learns Mandarin by ear. They can't read Chinese characters: they listen to each line and may look at its pinyin and English.

Rules:
- Two people, A and B, in one everyday situation that fits the deck's topic and the focus words. Say in "speakers" who they are.
- 6 to 10 lines. Each line is one short spoken sentence, at most 15 Chinese characters.
- Use every focus word at least once, written exactly as given, except words marked "extra": they are from other topics, so use one only if it fits the scene naturally. Use each word marked "new" at least twice, so it can be understood from context.
- Apart from the focus words, use only very common words for the learner's level.
- Everyday spoken Mainland Mandarin, Simplified characters. No pinyin and no Latin letters in "hanzi".
- "english" is a natural translation of the line.
- quiz: 3 multiple-choice questions in English about what happens in the dialogue (who wants what, where, when, how much), answerable by listening. Call the speakers by their roles ("the waiter"), never A or B. Each has 3 or 4 short options; answerIndex is the correct one. Don't ask what a word means.
- title: a short English title for the scene.`;

export function buildEpisodePrompt(input: {
  deckName: string;
  words: readonly FocusWord[];
  level: Level;
  previousTitle: string | null; // the deck's last episode, so a new one picks another scene
}): string {
  return [
    `Learner level: ${LEVELS[input.level]}`,
    `Deck (topic): ${input.deckName}`,
    ...(input.previousTitle
      ? [`The previous episode for this deck was "${input.previousTitle}": choose a different situation or moment.`]
      : []),
    "Focus words:",
    ...input.words.map((w) => `- ${w.hanzi} (${w.pinyin}): ${w.english} [${w.kind}]`),
  ].join("\n");
}
