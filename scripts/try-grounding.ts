/**
 * Smoke test against the real database: ground a few words the way step 4
 * will, and print what the dictionary decided. Run: npm run dict:try
 * (Unit tests use a hand-made dictionary; this checks the real one.)
 */
import { groundWords } from "@/lib/dictionary/lookup";
import { toToneMarks } from "@/lib/dictionary/pinyin";
import type { Candidate } from "@/lib/dictionary/grounding";

const samples: Candidate[] = [
  { hanzi: "奶茶", pinyin: ["nai3", "cha2"] }, // verified
  { hanzi: "银行", pinyin: ["yin2", "xing2"] }, // corrected: 行 is hang2 here
  { hanzi: "东西", pinyin: ["dong1", "xi5"] }, // verified: "thing", not "east and west"
  { hanzi: "我想喝茶", pinyin: ["wo3", "xiang3", "he1", "cha2"] }, // phrase
  { hanzi: "不客气", pinyin: ["bu2", "ke4", "qi5"] }, // corrected: dictionary tone bu4, not spoken bu2
  { hanzi: "𠀀", pinyin: ["ha1"] }, // dropped
];

async function main() {
  const results = await groundWords(samples);
  for (const result of results) {
    const pinyin = "pinyin" in result ? toToneMarks(result.pinyin) : "";
    const detail =
      result.status === "phrase" ? result.parts.map((p) => p.simplified).join(" · ")
      : result.status === "dropped" ? result.reason
      : result.entry.definitions.slice(0, 2).join("; ");
    console.log(`${result.hanzi}\t${result.status}\t${pinyin}\t${detail}`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
