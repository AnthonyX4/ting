import { isSpeakable, type DialogueTurn } from "@/lib/audio/keys";
import { SPEAKER_VOICES, type Episode, type EpisodeDraft, type EpisodeLine, type FocusWord, type QuizQuestion } from "./schema";

/**
 * Turning the model's draft into a stored episode. Pure, so every rule is testable:
 *   - lines: keep ones we can speak (Chinese, at most 60 characters), at most MAX_LINES
 *   - each line lists the focus words it contains (string search, not the model's claim)
 *   - quiz: keep well-formed questions, shuffle the options so the answer isn't always first
 */

export const MAX_LINES = 12;
export const MAX_QUESTIONS = 3;

export function speakableLines(draft: EpisodeDraft): EpisodeDraft["lines"] {
  return draft.lines
    .map((line) => ({ ...line, hanzi: line.hanzi.trim(), english: line.english.trim() }))
    .filter((line) => isSpeakable(line.hanzi))
    .slice(0, MAX_LINES);
}

/** Focus words that appear in a line, in the order they were picked. */
export function wordsInLine(hanzi: string, words: readonly FocusWord[]): number[] {
  return words.filter((w) => hanzi.includes(w.hanzi)).map((w) => w.id);
}

export function cleanQuiz(quiz: EpisodeDraft["quiz"], random: () => number = Math.random): QuizQuestion[] {
  return quiz
    .map((q) => ({ ...q, question: q.question.trim(), options: q.options.map((o) => o.trim()) }))
    .filter(
      (q) =>
        q.question !== "" &&
        q.options.length >= 2 &&
        q.options.length <= 5 &&
        q.options.every((o) => o !== "") &&
        new Set(q.options).size === q.options.length &&
        Number.isInteger(q.answerIndex) &&
        q.answerIndex >= 0 &&
        q.answerIndex < q.options.length,
    )
    .slice(0, MAX_QUESTIONS)
    .map((q) => {
      const answer = q.options[q.answerIndex];
      const options = shuffle(q.options, random);
      return { question: q.question, options, answerIndex: options.indexOf(answer) };
    });
}

/** Fisher–Yates shuffle (returns a copy). */
function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** `lines` are the speakable lines; `pinyin[i]` is the dictionary pinyin of lines[i]. */
export function buildEpisode(input: {
  day: string;
  deckId: number;
  draft: EpisodeDraft;
  lines: EpisodeDraft["lines"];
  pinyin: readonly string[];
  words: readonly FocusWord[];
  random?: () => number;
}): Episode {
  const lines: EpisodeLine[] = input.lines.map((line, i) => ({
    speaker: line.speaker,
    hanzi: line.hanzi,
    pinyin: input.pinyin[i],
    english: line.english,
    wordIds: wordsInLine(line.hanzi, input.words),
  }));
  return {
    day: input.day,
    deckId: input.deckId,
    title: input.draft.title.trim() || "Today's dialogue",
    speakers: { A: input.draft.speakers.A.trim() || "A", B: input.draft.speakers.B.trim() || "B" },
    words: [...input.words],
    lines,
    quiz: cleanQuiz(input.draft.quiz, input.random),
  };
}

/** The episode as dialogue turns for one two-speaker audio request (D24): A in the main voice, B in the second. */
export function dialogueTurns(lines: readonly Pick<EpisodeLine, "speaker" | "hanzi">[]): DialogueTurn[] {
  return lines.map((line) => ({ role: SPEAKER_VOICES[line.speaker], text: line.hanzi }));
}
