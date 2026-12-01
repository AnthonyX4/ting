/**
 * The tutor's instructions (SPEC 8.3). Pure, so the exact prompt is easy to read and test.
 */

export type TutorWord = {
  hanzi: string;
  pinyin: string;
  english: string;
  definitions: string[];
  exampleHanzi: string | null;
  exampleEnglish: string | null;
};

export type KnownWord = { hanzi: string; pinyin: string; english: string };

export type TutorContext = { word: TutorWord | null; knownWords: KnownWord[] };

export const MAX_KNOWN_WORDS = 200;

const RULES = `You are a patient Mandarin tutor for an English speaker who learns by ear and cannot read Chinese characters yet. They study with audio flashcards and ask you questions about the current card.

How to answer:
- Short and concrete: usually under 120 words. Plain text, no Markdown, no headings.
- Whenever you give Mandarin (a word, phrase or sentence), write it ONLY as a say block: [[zh: 汉字 | English meaning]]. The app adds a play button and the pinyin, so don't write the pinyin of a say block yourself.
- Each say block is shown as its own box on its own line: introduce it first ("At a restaurant you can say:"), then the block, then start a new sentence. Never continue a sentence right after a block.
- Never write Chinese characters outside say blocks. You may write pinyin with tone marks in your explanation when you talk about sounds and tones (e.g. "mǎi is a third tone").
- Build examples from the learner's known words where you can, plus at most one or two new words.
- Everyday spoken Mainland Mandarin, Simplified characters.
- If you're not sure about something, say so rather than guess.`;

export function buildInstructions(context: TutorContext): string {
  const parts = [RULES];

  if (context.word) {
    const w = context.word;
    const lines = [
      "The current card:",
      `- ${w.hanzi} (${w.pinyin}): ${w.english}`,
      w.definitions.length > 0 ? `- Dictionary (CC-CEDICT): ${w.definitions.join("; ")}` : null,
      w.exampleHanzi ? `- Example on the card: ${w.exampleHanzi}${w.exampleEnglish ? ` (${w.exampleEnglish})` : ""}` : null,
    ];
    parts.push(lines.filter(Boolean).join("\n"));
  } else {
    parts.push("No card is selected right now; answer general questions about Mandarin.");
  }

  if (context.knownWords.length > 0) {
    const list = context.knownWords
      .slice(0, MAX_KNOWN_WORDS)
      .map((k) => `${k.hanzi} ${k.pinyin}: ${k.english}`)
      .join("\n");
    parts.push(`Words the learner has already studied:\n${list}`);
  } else {
    parts.push("The learner hasn't studied any words yet.");
  }

  return parts.join("\n\n");
}
