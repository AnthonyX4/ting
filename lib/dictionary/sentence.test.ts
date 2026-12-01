import { describe, expect, it } from "vitest";
import { groundWord } from "./grounding";
import { toToneMarks } from "./pinyin";
import { sentenceCandidate } from "./sentence";
import type { CedictEntry } from "./types";

describe("sentenceCandidate + grounding", () => {
  const entries: CedictEntry[] = [
    { id: 1, simplified: "我", traditional: "我", pinyin: "wo3", definitions: ["I"] },
    { id: 2, simplified: "吃", traditional: "吃", pinyin: "chi1", definitions: ["to eat"] },
    { id: 3, simplified: "了", traditional: "了", pinyin: "le5", definitions: ["(completed action marker)"] },
    { id: 4, simplified: "了", traditional: "了", pinyin: "liao3", definitions: ["to finish", "to understand"] },
  ];
  const dictionary = new Map<string, CedictEntry[]>();
  for (const e of entries) dictionary.set(e.simplified, [...(dictionary.get(e.simplified) ?? []), e]);

  it("uses the sentence context to pick the right dictionary reading (了 → le)", () => {
    const result = groundWord(sentenceCandidate("我吃了。"), dictionary);
    expect("pinyin" in result && toToneMarks(result.pinyin)).toBe("wǒ chī le");
  });

  it("strips punctuation and Latin letters before reading", () => {
    expect(sentenceCandidate("你好，Tom！").hanzi).toBe("你好");
  });
});
