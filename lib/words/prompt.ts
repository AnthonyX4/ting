import { LEVELS, type GenerateInput } from "./schema";

/**
 * The instructions for word generation (SPEC 8.1, 8.2). Pure, so the exact
 * prompt is easy to read and test.
 */
export const SYSTEM_PROMPT = `You suggest Mandarin vocabulary for an English speaker who learns by ear and cannot read Chinese characters yet.

Rules:
- Everyday spoken Mainland Mandarin, Simplified characters.
- pinyin: one numbered syllable per Chinese character, lowercase, ü written as v (lv4), neutral tone as 5 (ma1 ma5).
- Use DICTIONARY tones, not spoken tone changes: 不 is always bu4 and 一 is always yi1, even before another tone.
- english: a short gloss for the sense that fits the topic (a few words, not a definition list).
- example: one short, natural sentence (at most 12 characters) using the word plus beginner (HSK 1–2) vocabulary. Write numbers in Chinese characters, not digits. End it with "。" or "？". Its pinyin covers the Chinese characters only, not punctuation.
- Prefer single words a learner would actually say; only suggest a short phrase when no single word fits.
- Never suggest a word from the "already saved" list.`;

export function buildPrompt(input: GenerateInput, alreadySaved: readonly string[]): string {
  const lines = [
    `Topic or English words: ${input.topic}`,
    `Level: ${LEVELS[input.level]}`,
    `Number of words: ${input.count}`,
    "If the topic is a list of English words, give one Mandarin word per English word, in the same order.",
  ];
  if (alreadySaved.length > 0) {
    lines.push(`Already saved (do not suggest): ${alreadySaved.join("、")}`);
  }
  return lines.join("\n");
}
