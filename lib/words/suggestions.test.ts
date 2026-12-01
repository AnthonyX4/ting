import { describe, expect, it } from "vitest";
import { groundWord } from "@/lib/dictionary/grounding";
import type { CedictEntry } from "@/lib/dictionary/types";
import { candidatesFor, chineseCharactersOnly, savedKey, toSuggestion } from "./suggestions";
import type { GeneratedWord } from "./schema";

// A small dictionary with real CC-CEDICT lines.
const entries: CedictEntry[] = [
  { id: 1, simplified: "奶茶", traditional: "奶茶", pinyin: "nai3 cha2", definitions: ["milk tea"] },
  { id: 2, simplified: "我", traditional: "我", pinyin: "wo3", definitions: ["I", "me", "my"] },
  { id: 3, simplified: "想", traditional: "想", pinyin: "xiang3", definitions: ["to think", "to want"] },
  { id: 4, simplified: "喝", traditional: "喝", pinyin: "he1", definitions: ["to drink"] },
  { id: 5, simplified: "银行", traditional: "銀行", pinyin: "yin2 hang2", definitions: ["bank"] },
  { id: 6, simplified: "去", traditional: "去", pinyin: "qu4", definitions: ["to go"] },
  { id: 7, simplified: "少", traditional: "少", pinyin: "shao3", definitions: ["few", "less"] },
  { id: 8, simplified: "冰", traditional: "冰", pinyin: "bing1", definitions: ["ice"] },
];
const dictionary = new Map<string, CedictEntry[]>();
for (const e of entries) dictionary.set(e.simplified, [...(dictionary.get(e.simplified) ?? []), e]);

function suggest(word: GeneratedWord, saved: Set<string> = new Set()) {
  const c = candidatesFor(word);
  return toSuggestion(word, groundWord(c.word, dictionary), groundWord(c.example, dictionary), saved);
}

const milkTea: GeneratedWord = {
  hanzi: "奶茶",
  pinyin: ["nai3", "cha2"],
  english: "milk tea",
  example: { hanzi: "我想喝奶茶。", pinyin: ["wo3", "xiang3", "he1", "nai3", "cha2"], english: "I want milk tea." },
};

describe("chineseCharactersOnly", () => {
  it("drops punctuation, digits and Latin letters", () => {
    expect(chineseCharactersOnly("我想喝奶茶。")).toBe("我想喝奶茶");
    expect(chineseCharactersOnly("你好，Tom！2杯？")).toBe("你好杯");
  });
});

describe("toSuggestion", () => {
  it("verified word: dictionary pinyin in tone marks, definitions shown (check A)", () => {
    expect(suggest(milkTea)).toMatchObject({
      hanzi: "奶茶",
      pinyin: "nǎi chá",
      status: "verified",
      definitions: ["milk tea"],
      cedictId: 1,
      alreadySaved: false,
    });
  });

  it("corrected word keeps the model's pinyin for comparison", () => {
    const bank = { ...milkTea, hanzi: "银行", pinyin: ["yin2", "xing2"], english: "bank" };
    expect(suggest(bank)).toMatchObject({ status: "corrected", pinyin: "yín háng", modelPinyin: "yín xíng" });
  });

  it("example pinyin comes from the dictionary when every word is found (check C)", () => {
    expect(suggest(milkTea).example).toEqual({
      hanzi: "我想喝奶茶。",
      pinyin: "wǒ xiǎng hē nǎi chá",
      english: "I want milk tea.",
      check: "dictionary",
    });
  });

  it("flags an example whose pinyin the dictionary corrected", () => {
    const wrongTone = { ...milkTea, example: { ...milkTea.example, pinyin: ["wo3", "xiang3", "he4", "nai3", "cha2"] } };
    // he4 matches no entry for 喝 at that position → falls back to the dictionary's preferred reading he1
    expect(suggest(wrongTone).example).toMatchObject({ pinyin: "wǒ xiǎng hē nǎi chá", check: "corrected" });
  });

  it("leaves an example unchecked when a character isn't in the dictionary", () => {
    const unknown = { ...milkTea, example: { ...milkTea.example, hanzi: "我爱奶茶。", pinyin: ["wo3", "ai4", "nai3", "cha2"] } };
    expect(suggest(unknown).example).toMatchObject({ pinyin: "wǒ ài nǎi chá", check: "unchecked" });
  });

  it("phrase: definitions list each part", () => {
    const lessIce = { ...milkTea, hanzi: "少冰", pinyin: ["shao3", "bing1"], english: "less ice" };
    expect(suggest(lessIce)).toMatchObject({
      status: "phrase",
      pinyin: "shǎo bīng",
      cedictId: null,
      definitions: ["少 shǎo: few", "冰 bīng: ice"],
    });
  });

  it("dropped word shows the model's pinyin and no definitions", () => {
    const unknown = { ...milkTea, hanzi: "爱茶", pinyin: ["ai4", "cha2"], english: "love tea" };
    expect(suggest(unknown)).toMatchObject({ status: "dropped", pinyin: "ài chá", definitions: [], cedictId: null });
  });

  it("marks words already in the bank (same characters and pinyin)", () => {
    expect(suggest(milkTea, new Set([savedKey("奶茶", "nǎi chá")])).alreadySaved).toBe(true);
    expect(suggest(milkTea, new Set([savedKey("奶茶", "nài chá")])).alreadySaved).toBe(false);
  });
});
