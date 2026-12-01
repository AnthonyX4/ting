import { convert } from "pinyin-pro";

/**
 * Pinyin normalization. Two jobs:
 *
 * 1. toCanonical(): one comparison form, so the model's pinyin and the
 *    dictionary's pinyin can be checked with ===. Like lowercasing emails
 *    before a uniqueness check.
 * 2. toToneMarks(): CC-CEDICT's numbered pinyin → tone marks for display.
 *
 * Canonical form: lowercase, numbered, one space between syllables,
 * ü written as "v", neutral tone written as 5.
 *   "Bei3 jing1" → "bei3 jing1"     ["ma1", "ma"] → "ma1 ma5"
 *   "lu:4" / "lü4" / "lǜ" → "lv4"   "ma0" (pinyin-pro's neutral) → "ma5"
 */

const TONE_MARKED_VOWEL = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/;

/** Normalize pinyin to the canonical comparison form. Accepts a string or an array of syllables. */
export function toCanonical(pinyin: string | readonly string[]): string {
  const text = typeof pinyin === "string" ? pinyin : pinyin.join(" ");
  return text
    .normalize("NFC") // "ǎ" can be one code point or "a" + a combining mark; make them identical
    .toLowerCase()
    .replace(/['’]/g, " ") // "xi1'an1" → "xi1 an1"
    .split(/\s+/)
    .filter(Boolean)
    .map(canonicalSyllable)
    .join(" ");
}

function canonicalSyllable(syllable: string): string {
  let s = syllable;
  if (TONE_MARKED_VOWEL.test(s)) {
    s = convert(s, { format: "symbolToNum" }); // "hàn" → "han4" (safe here: one syllable at a time)
  }
  s = s.replace(/u:|ü/g, "v"); // CC-CEDICT writes "u:", pinyin-pro "ü"; pick one spelling
  s = s.replace(/0$/, "5"); // pinyin-pro writes the neutral tone as 0, CC-CEDICT as 5
  if (/^[a-z]+$/.test(s)) s += "5"; // no tone number at all = neutral tone ("ma" → "ma5")
  return s;
}

/**
 * CC-CEDICT numbered pinyin → tone marks, keeping CC-CEDICT's capitals.
 *   "han4 zi4" → "hàn zì"   "lu:4" → "lǜ"   "ma1 ma5" → "mā ma"   "Bei3 jing1" → "Běi jīng"
 */
export function toToneMarks(cedictPinyin: string): string {
  const prepared = cedictPinyin
    .replace(/u:/g, "v")
    .replace(/U:/g, "V")
    .replace(/(\S)5(?=\s|$)/g, "$1"); // neutral tone has no mark; pinyin-pro leaves "5" as is
  return convert(prepared);
}
