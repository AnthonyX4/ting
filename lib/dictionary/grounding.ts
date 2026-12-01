import { pinyin as libraryReading } from "pinyin-pro";
import { toCanonical } from "./pinyin";
import type { CedictEntry, Dictionary } from "./types";

/**
 * Grounding: check a word the LLM proposed against CC-CEDICT (SPEC 8.2).
 * The LLM proposes, the dictionary decides. Pure function: the caller looks
 * up the dictionary entries first (lib/dictionary/lookup.ts), so this can be
 * unit-tested with a hand-made dictionary.
 */

/** A word as the LLM proposes it: simplified hanzi + numbered pinyin syllables. */
export type Candidate = { hanzi: string; pinyin: readonly string[] };

export type GroundingResult =
  /** The model's pinyin matches a dictionary reading. */
  | { status: "verified"; hanzi: string; pinyin: string; entry: CedictEntry }
  /** The word exists but the model's pinyin was wrong: the dictionary's reading wins. */
  | { status: "corrected"; hanzi: string; pinyin: string; entry: CedictEntry; modelPinyin: string }
  /** Not one dictionary entry, but every part is (e.g. 我想喝 = 我 + 想 + 喝). */
  | { status: "phrase"; hanzi: string; pinyin: string; parts: CedictEntry[] }
  /** Some part isn't in the dictionary: the word is not saved. */
  | { status: "dropped"; hanzi: string; reason: string };

/** Longest piece a phrase is split into. Longer words are still found when they are the whole candidate. */
export const MAX_PART_LENGTH = 4;

/** pinyin in results is CC-CEDICT's own numbered form, e.g. "han4 zi4"; use toToneMarks() to display it. */
export function groundWord(candidate: Candidate, dictionary: Dictionary): GroundingResult {
  const hanzi = candidate.hanzi.trim();
  const modelPinyin = toCanonical(candidate.pinyin);

  // 1. The whole word is a dictionary entry.
  const entries = dictionary.get(hanzi) ?? [];
  if (entries.length > 0) {
    const matching = entries.filter((e) => toCanonical(e.pinyin) === modelPinyin);
    if (matching.length > 0) {
      const entry = pickEntry(matching, hanzi);
      return { status: "verified", hanzi, pinyin: entry.pinyin, entry };
    }
    const entry = pickEntry(entries, hanzi);
    return { status: "corrected", hanzi, pinyin: entry.pinyin, entry, modelPinyin };
  }

  // 2. Not one entry: try to split it into dictionary words.
  const parts = splitIntoWords(hanzi, dictionary);
  if (!parts) {
    return { status: "dropped", hanzi, reason: "not in CC-CEDICT" };
  }

  // Each part's reading: the model's syllables for that part when they line up
  // one syllable per character, otherwise the dictionary's preferred reading.
  const modelSyllables = modelPinyin.split(" ");
  const alignsByCharacter = modelSyllables.length === characters(hanzi).length;
  let position = 0;
  const partEntries = parts.map((part) => {
    const length = characters(part).length;
    const partPinyin = modelSyllables.slice(position, position + length).join(" ");
    position += length;
    const partOptions = dictionary.get(part) ?? [];
    const matching = alignsByCharacter
      ? partOptions.filter((e) => toCanonical(e.pinyin) === partPinyin)
      : [];
    return pickEntry(matching.length > 0 ? matching : partOptions, part);
  });

  return {
    status: "phrase",
    hanzi,
    pinyin: partEntries.map((e) => e.pinyin).join(" "),
    parts: partEntries,
  };
}

/**
 * Split hanzi into dictionary words with bidirectional maximum matching, the
 * classic dictionary-only way to split Chinese text:
 *   - forward: at each position take the longest dictionary word (up to MAX_PART_LENGTH), left to right
 *   - backward: the same from the end, right to left
 *   - keep the split with fewer words; then fewer single characters; on a tie, backward
 *     (it is right more often, e.g. 要点心 → 要 · 点心, not 要点 "main point" · 心)
 * Returns null if some character can't be covered.
 *   我想喝茶 → 我 · 想 · 喝茶  (喝茶 is longer than 喝, so it wins)
 */
export function splitIntoWords(hanzi: string, dictionary: Dictionary): string[] | null {
  const chars = characters(hanzi);
  const forward = longestMatch(chars, dictionary);
  const backward = longestMatch([...chars].reverse(), dictionary, true)?.reverse() ?? null;
  if (!forward || !backward) return forward ?? backward;

  const singles = (parts: string[]) => parts.filter((p) => characters(p).length === 1).length;
  if (forward.length !== backward.length) return forward.length < backward.length ? forward : backward;
  return singles(forward) < singles(backward) ? forward : backward;
}

/** Greedy longest match over `chars`. With `reversed`, chars run right to left and each piece is flipped back. */
function longestMatch(chars: readonly string[], dictionary: Dictionary, reversed = false): string[] | null {
  const word = (from: number, length: number) => {
    const piece = chars.slice(from, from + length);
    return (reversed ? [...piece].reverse() : piece).join("");
  };
  const parts: string[] = [];
  let start = 0;
  while (start < chars.length) {
    let length = Math.min(MAX_PART_LENGTH, chars.length - start);
    while (length > 0 && !dictionary.has(word(start, length))) {
      length--;
    }
    if (length === 0) return null; // nothing in the dictionary starts (or ends) here
    parts.push(word(start, length));
    start += length;
  }
  return parts;
}

/**
 * Every piece of hanzi that grounding might look up: the whole word plus all
 * substrings up to MAX_PART_LENGTH. lookup.ts fetches them in ONE query
 * (instead of one query per piece, the N+1 problem).
 */
export function lookupKeysFor(hanzi: string): string[] {
  const chars = characters(hanzi.trim());
  const keys = new Set<string>([chars.join("")]);
  for (let start = 0; start < chars.length; start++) {
    for (let length = 1; length <= MAX_PART_LENGTH && start + length <= chars.length; length++) {
      keys.add(chars.slice(start, start + length).join(""));
    }
  }
  return [...keys];
}

/**
 * When several dictionary entries fit, pick one with three tie-breakers, in order:
 *   1. a common word over a proper noun (CC-CEDICT capitalizes those: "Hao3" the surname)
 *   2. a real word over a cross-reference ("variant of …", "see …", "used in …")
 *   3. the reading pinyin-pro's word list prefers for this hanzi
 * then dictionary order. pinyin-pro only breaks ties between readings the
 * dictionary already has; it never introduces one.
 */
export function pickEntry(entries: readonly CedictEntry[], hanzi: string): CedictEntry {
  if (entries.length === 0) throw new Error(`pickEntry: no entries for ${hanzi}`);
  // toneSandhi off: CC-CEDICT writes the dictionary tone (一 yi1), not the spoken one (yi2 before tone 4).
  const preferred = toCanonical(libraryReading(hanzi, { toneType: "num", toneSandhi: false }));

  const score = (e: CedictEntry) => [
    isProperNoun(e) ? 0 : 1,
    isCrossReference(e) ? 0 : 1,
    toCanonical(e.pinyin) === preferred ? 1 : 0,
  ];

  // Stable: entries with equal scores keep dictionary order.
  return [...entries].sort((a, b) => compareScores(score(b), score(a)))[0];
}

function compareScores(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function isProperNoun(entry: CedictEntry): boolean {
  return /^[A-Z]/.test(entry.pinyin);
}

const CROSS_REFERENCE = /^(old |archaic )?variant of |^see |^used in |^surname /i;

function isCrossReference(entry: CedictEntry): boolean {
  return entry.definitions.every((d) => CROSS_REFERENCE.test(d));
}

/** Split into characters by code point, so rare hanzi outside the BMP count as one character. */
function characters(text: string): string[] {
  return Array.from(text);
}
