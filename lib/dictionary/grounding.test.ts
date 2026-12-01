import { describe, expect, it } from "vitest";
import { groundWord, lookupKeysFor, pickEntry, splitIntoWords } from "./grounding";
import type { CedictEntry } from "./types";

// A tiny hand-made dictionary with real CC-CEDICT lines.
const entries: CedictEntry[] = [
  { id: 1, simplified: "好", traditional: "好", pinyin: "hao3", definitions: ["good"] },
  { id: 2, simplified: "好", traditional: "好", pinyin: "hao4", definitions: ["to be fond of"] },
  { id: 3, simplified: "银行", traditional: "銀行", pinyin: "yin2 hang2", definitions: ["bank"] },
  { id: 4, simplified: "妈妈", traditional: "媽媽", pinyin: "ma1 ma5", definitions: ["mama"] },
  { id: 5, simplified: "我", traditional: "我", pinyin: "wo3", definitions: ["I", "me"] },
  { id: 6, simplified: "想", traditional: "想", pinyin: "xiang3", definitions: ["to think", "to want"] },
  { id: 7, simplified: "喝", traditional: "喝", pinyin: "he1", definitions: ["to drink"] },
  { id: 8, simplified: "喝", traditional: "喝", pinyin: "he4", definitions: ["to shout"] },
  { id: 9, simplified: "茶", traditional: "茶", pinyin: "cha2", definitions: ["tea"] },
  { id: 10, simplified: "喝茶", traditional: "喝茶", pinyin: "he1 cha2", definitions: ["to drink tea"] },
  { id: 11, simplified: "北京", traditional: "北京", pinyin: "Bei3 jing1", definitions: ["Beijing"] },
  { id: 12, simplified: "东西", traditional: "東西", pinyin: "dong1 xi1", definitions: ["east and west"] },
  { id: 13, simplified: "东西", traditional: "東西", pinyin: "dong1 xi5", definitions: ["thing", "stuff"] },
];

const dictionary = new Map<string, CedictEntry[]>();
for (const entry of entries) {
  dictionary.set(entry.simplified, [...(dictionary.get(entry.simplified) ?? []), entry]);
}

describe("groundWord", () => {
  it("verifies a word whose pinyin matches the dictionary", () => {
    const result = groundWord({ hanzi: "银行", pinyin: ["yin2", "hang2"] }, dictionary);
    expect(result).toMatchObject({ status: "verified", pinyin: "yin2 hang2", entry: { id: 3 } });
  });

  it("verifies any valid reading, not only the most common one", () => {
    const result = groundWord({ hanzi: "好", pinyin: ["hao4"] }, dictionary);
    expect(result).toMatchObject({ status: "verified", entry: { id: 2 } });
  });

  it("corrects wrong pinyin: the dictionary wins", () => {
    // A classic LLM mistake: 行 read as xing2 instead of hang2
    const result = groundWord({ hanzi: "银行", pinyin: ["yin2", "xing2"] }, dictionary);
    expect(result).toMatchObject({
      status: "corrected",
      pinyin: "yin2 hang2",
      modelPinyin: "yin2 xing2",
    });
  });

  it("compares normalized pinyin (neutral tone, capitals)", () => {
    expect(groundWord({ hanzi: "妈妈", pinyin: ["ma1", "ma"] }, dictionary).status).toBe("verified");
    expect(groundWord({ hanzi: "北京", pinyin: ["bei3", "jing1"] }, dictionary)).toMatchObject({
      status: "verified",
      pinyin: "Bei3 jing1", // the dictionary's form is kept
    });
  });

  it("tells same-character words apart by tone", () => {
    expect(groundWord({ hanzi: "东西", pinyin: ["dong1", "xi5"] }, dictionary)).toMatchObject({
      status: "verified",
      entry: { definitions: ["thing", "stuff"] },
    });
  });

  it("builds a phrase from dictionary words, using the model's tones to pick each reading", () => {
    const result = groundWord({ hanzi: "我想喝茶", pinyin: ["wo3", "xiang3", "he1", "cha2"] }, dictionary);
    expect(result.status).toBe("phrase");
    if (result.status !== "phrase") return;
    expect(result.parts.map((p) => p.simplified)).toEqual(["我", "想", "喝茶"]);
    expect(result.pinyin).toBe("wo3 xiang3 he1 cha2");
  });

  it("drops a word when some character isn't in the dictionary", () => {
    expect(groundWord({ hanzi: "我想喝咖啡", pinyin: ["wo3"] }, dictionary)).toMatchObject({
      status: "dropped",
    });
  });
});

describe("splitIntoWords", () => {
  it("takes the longest dictionary word at each position", () => {
    expect(splitIntoWords("我想喝茶", dictionary)).toEqual(["我", "想", "喝茶"]);
  });

  it("returns null when a character can't be covered", () => {
    expect(splitIntoWords("我爱茶", dictionary)).toBeNull();
  });

  it("splits both ways and keeps the better split (要点心 → 要 · 点心, not 要点 · 心)", () => {
    const words = ["您", "要", "要点", "点", "点心", "心", "吗", "这个", "这", "个", "多少", "多", "少", "钱"];
    const small = new Map(words.map((w, i) => [w, [{ id: i, simplified: w, traditional: w, pinyin: "x", definitions: [] }]]));
    expect(splitIntoWords("您要点心吗", small)).toEqual(["您", "要", "点心", "吗"]);
    expect(splitIntoWords("这个多少钱", small)).toEqual(["这个", "多少", "钱"]);
  });
});

describe("pickEntry", () => {
  it("prefers a common word over a proper noun", () => {
    const options: CedictEntry[] = [
      { id: 1, simplified: "好", traditional: "好", pinyin: "Hao3", definitions: ["Hao (a place name)"] },
      { id: 2, simplified: "好", traditional: "好", pinyin: "hao3", definitions: ["good"] },
    ];
    expect(pickEntry(options, "好").id).toBe(2);
  });

  it("prefers a real word over a cross-reference", () => {
    const options: CedictEntry[] = [
      { id: 1, simplified: "好", traditional: "好", pinyin: "hao3", definitions: ["variant of 号"] },
      { id: 2, simplified: "好", traditional: "好", pinyin: "hao3", definitions: ["good"] },
    ];
    expect(pickEntry(options, "好").id).toBe(2);
  });

  it("breaks remaining ties with pinyin-pro's preferred reading", () => {
    // 好 alone is usually hǎo, so hao3 wins over hao4 even though hao4 comes first
    const options: CedictEntry[] = [
      { id: 1, simplified: "好", traditional: "好", pinyin: "hao4", definitions: ["to be fond of"] },
      { id: 2, simplified: "好", traditional: "好", pinyin: "hao3", definitions: ["good"] },
    ];
    expect(pickEntry(options, "好").id).toBe(2);
  });
});

describe("lookupKeysFor", () => {
  it("lists the whole word and every piece up to 4 characters, once each", () => {
    expect(lookupKeysFor("喝茶")).toEqual(["喝茶", "喝", "茶"]);
    expect(lookupKeysFor("我想喝茶").length).toBe(10); // 4 + 3 + 2 + 1
  });
});

describe("real-data case: 绿", () => {
  // CC-CEDICT has two lowercase entries: lu:4 (green) and lu4 (used in names).
  const lv: CedictEntry[] = [
    { id: 1, simplified: "绿", traditional: "綠", pinyin: "lu:4", definitions: ["green"] },
    { id: 2, simplified: "绿", traditional: "綠", pinyin: "lu4", definitions: ["used in names"] },
  ];
  const lvDictionary = new Map([["绿", lv]]);

  it("matches lü4 to 'green', keeping ü and u apart", () => {
    expect(groundWord({ hanzi: "绿", pinyin: ["lü4"] }, lvDictionary)).toMatchObject({
      status: "verified",
      entry: { definitions: ["green"] },
    });
  });

  it("known limit: lu4 (umlaut dropped) is verified against the 'used in names' entry", () => {
    // No meaning check yet, so a valid-but-wrong reading passes (see HANDOFF open idea).
    expect(groundWord({ hanzi: "绿", pinyin: ["lu4"] }, lvDictionary)).toMatchObject({
      status: "verified",
      entry: { id: 2 },
    });
  });
});
