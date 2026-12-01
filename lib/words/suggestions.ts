import type { Candidate, GroundingResult } from "@/lib/dictionary/grounding";
import { toCanonical, toToneMarks } from "@/lib/dictionary/pinyin";
import type { ExampleCheck, GeneratedWord, Suggestion } from "./schema";

/**
 * Turn the model's words plus their dictionary results into Suggestions.
 * Pure: generate.ts does the model call and the database lookup.
 *
 * Two checks (HANDOFF "open idea", options A and C):
 *   A. the word's CC-CEDICT definitions are shown beside the model's English
 *   C. the example sentence is grounded like a phrase, so its pinyin comes
 *      from the dictionary whenever every word in it is found
 */

/** Characters only: the dictionary has no entries for punctuation. */
export function chineseCharactersOnly(text: string): string {
  return Array.from(text)
    .filter((ch) => /[㐀-䶿一-鿿]/.test(ch))
    .join("");
}

/** The two dictionary checks to run for one generated word. */
export function candidatesFor(word: GeneratedWord): { word: Candidate; example: Candidate } {
  return {
    word: { hanzi: word.hanzi.trim(), pinyin: word.pinyin },
    example: { hanzi: chineseCharactersOnly(word.example.hanzi), pinyin: word.example.pinyin },
  };
}

/** Key for "is this word already in my bank?": same characters and same reading. */
export function savedKey(hanzi: string, pinyinMarks: string): string {
  return `${hanzi}|${pinyinMarks}`;
}

export function toSuggestion(
  word: GeneratedWord,
  wordResult: GroundingResult,
  exampleResult: GroundingResult,
  saved: ReadonlySet<string>,
): Suggestion {
  const modelPinyin = toToneMarks(toCanonical(word.pinyin));
  const pinyin = "pinyin" in wordResult ? toToneMarks(wordResult.pinyin) : modelPinyin;

  return {
    hanzi: wordResult.hanzi,
    pinyin,
    english: word.english.trim(),
    status: wordResult.status,
    modelPinyin,
    definitions: definitionsOf(wordResult),
    cedictId: wordResult.status === "verified" || wordResult.status === "corrected" ? wordResult.entry.id : null,
    example: {
      hanzi: word.example.hanzi.trim(),
      english: word.example.english.trim(),
      ...examplePinyin(word, exampleResult),
    },
    alreadySaved: saved.has(savedKey(wordResult.hanzi, pinyin)),
  };
}

function definitionsOf(result: GroundingResult): string[] {
  switch (result.status) {
    case "verified":
    case "corrected":
      return result.entry.definitions.slice(0, 4);
    case "phrase":
      return result.parts.map((part) => `${part.simplified} ${toToneMarks(part.pinyin)}: ${part.definitions[0]}`);
    case "dropped":
      return [];
  }
}

function examplePinyin(word: GeneratedWord, result: GroundingResult): { pinyin: string; check: ExampleCheck } {
  const modelPinyin = toCanonical(word.example.pinyin);
  if (!("pinyin" in result) || result.hanzi === "") {
    return { pinyin: toToneMarks(modelPinyin), check: "unchecked" };
  }
  const changed = toCanonical(result.pinyin) !== modelPinyin;
  return { pinyin: toToneMarks(result.pinyin), check: changed ? "corrected" : "dictionary" };
}
