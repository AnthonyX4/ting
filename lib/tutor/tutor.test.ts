import { describe, expect, it } from "vitest";
import { groundWord } from "@/lib/dictionary/grounding";
import { toToneMarks } from "@/lib/dictionary/pinyin";
import type { CedictEntry } from "@/lib/dictionary/types";
import { sayCandidate } from "./pinyin";
import { buildInstructions } from "./prompt";
import { parseReply } from "./say";

describe("parseReply", () => {
  it("splits text and say blocks", () => {
    expect(parseReply("Try this: [[zh: 我想喝茶 | I'd like some tea]] Easy!")).toEqual([
      { type: "text", text: "Try this:" },
      { type: "say", hanzi: "我想喝茶", english: "I'd like some tea" },
      { type: "text", text: "Easy!" },
    ]);
  });

  it("allows a block without English and loose spacing", () => {
    expect(parseReply("[[ zh:买单 ]]")).toEqual([{ type: "say", hanzi: "买单", english: "" }]);
  });

  it("hides a block that is still streaming in", () => {
    expect(parseReply("Say it like this: [[zh: 我想")).toEqual([{ type: "text", text: "Say it like this:" }]);
  });

  it("leaves ordinary text alone", () => {
    expect(parseReply("mǎi is a third tone.")).toEqual([{ type: "text", text: "mǎi is a third tone." }]);
  });
});

describe("sayCandidate + grounding", () => {
  const entries: CedictEntry[] = [
    { id: 1, simplified: "我", traditional: "我", pinyin: "wo3", definitions: ["I"] },
    { id: 2, simplified: "吃", traditional: "吃", pinyin: "chi1", definitions: ["to eat"] },
    { id: 3, simplified: "了", traditional: "了", pinyin: "le5", definitions: ["(completed action marker)"] },
    { id: 4, simplified: "了", traditional: "了", pinyin: "liao3", definitions: ["to finish", "to understand"] },
  ];
  const dictionary = new Map<string, CedictEntry[]>();
  for (const e of entries) dictionary.set(e.simplified, [...(dictionary.get(e.simplified) ?? []), e]);

  it("uses the sentence context to pick the right dictionary reading (了 → le)", () => {
    const result = groundWord(sayCandidate("我吃了。"), dictionary);
    expect("pinyin" in result && toToneMarks(result.pinyin)).toBe("wǒ chī le");
  });

  it("strips punctuation and Latin letters before reading", () => {
    expect(sayCandidate("你好，Tom！").hanzi).toBe("你好");
  });
});

describe("buildInstructions", () => {
  const word = {
    hanzi: "买单",
    pinyin: "mǎi dān",
    english: "pay the bill",
    definitions: ["to pay the bill"],
    exampleHanzi: "我们买单。",
    exampleEnglish: "We'll pay the bill.",
  };

  it("includes the rules, the current card and the known words", () => {
    const text = buildInstructions({ word, knownWords: [{ hanzi: "茶", pinyin: "chá", english: "tea" }] });
    expect(text).toContain("[[zh: 汉字 | English meaning]]");
    expect(text).toContain("- 买单 (mǎi dān): pay the bill");
    expect(text).toContain("Dictionary (CC-CEDICT): to pay the bill");
    expect(text).toContain("茶 chá: tea");
  });

  it("says when there's no card and no known words", () => {
    const text = buildInstructions({ word: null, knownWords: [] });
    expect(text).toContain("No card is selected");
    expect(text).toContain("hasn't studied any words");
  });
});
