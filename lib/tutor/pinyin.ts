import { pinyin as libraryPinyin } from "pinyin-pro";
import type { Candidate } from "@/lib/dictionary/grounding";
import { chineseCharactersOnly } from "@/lib/words/suggestions";

/**
 * Pinyin for the tutor's say blocks, without trusting the model.
 *
 * pinyin-pro reads the whole sentence in context (了 after a verb → le), which
 * gives one syllable per character. That reading is passed to the dictionary
 * check as the "candidate", exactly like the model's pinyin in Add words:
 * the dictionary keeps it where it matches a real reading and corrects it where not.
 * Dictionary tones, no tone sandhi (不 bu4, 一 yi1), like the rest of the app.
 */
export function sayCandidate(text: string): Candidate {
  const hanzi = chineseCharactersOnly(text);
  const syllables = hanzi ? libraryPinyin(hanzi, { toneType: "num", type: "array", toneSandhi: false }) : [];
  return { hanzi, pinyin: syllables };
}
