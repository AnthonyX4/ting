import { MockLanguageModelV4 } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { groundWord, lookupKeysFor, type Candidate } from "@/lib/dictionary/grounding";
import type { CedictEntry } from "@/lib/dictionary/types";

/**
 * generateSuggestions() end to end with the network parts replaced:
 * a mock model instead of OpenAI, a hand-made dictionary instead of Supabase.
 * Checks the AI SDK parses our Zod schema, the retry, the count limit,
 * and that words and examples are matched to the right dictionary results.
 */

vi.mock("server-only", () => ({}));

const replies: string[] = [];
const model = new MockLanguageModelV4({
  doGenerate: async () => ({
    content: [{ type: "text", text: replies.shift() ?? "" }],
    finishReason: { unified: "stop", raw: undefined },
    usage: {
      inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
      outputTokens: { total: 20, text: 20, reasoning: undefined },
    },
    warnings: [],
  }),
});
vi.mock("@/lib/ai", () => ({ TEXT_MODEL: model }));

const consumeUsage = vi.fn(async () => 1);
vi.mock("@/lib/usage", () => ({ consumeUsage: () => consumeUsage() }));

vi.mock("./store", () => ({
  getSavedWords: async () => [{ hanzi: "吸管", pinyin: "xī guǎn" }],
}));

const entries: CedictEntry[] = [
  { id: 1, simplified: "奶茶", traditional: "奶茶", pinyin: "nai3 cha2", definitions: ["milk tea"] },
  { id: 2, simplified: "吸管", traditional: "吸管", pinyin: "xi1 guan3", definitions: ["straw"] },
  { id: 3, simplified: "我", traditional: "我", pinyin: "wo3", definitions: ["I"] },
  { id: 4, simplified: "要", traditional: "要", pinyin: "yao4", definitions: ["to want"] },
  { id: 5, simplified: "一", traditional: "一", pinyin: "yi1", definitions: ["one"] },
  { id: 6, simplified: "个", traditional: "個", pinyin: "ge4", definitions: ["classifier"] },
];
const dictionary = new Map<string, CedictEntry[]>();
for (const e of entries) dictionary.set(e.simplified, [...(dictionary.get(e.simplified) ?? []), e]);

const lookedUp: string[][] = [];
vi.mock("@/lib/dictionary/lookup", () => ({
  groundWords: async (candidates: Candidate[]) => {
    lookedUp.push(candidates.flatMap((c) => lookupKeysFor(c.hanzi)));
    return candidates.map((c) => groundWord(c, dictionary));
  },
}));

const { generateSuggestions } = await import("./generate");

const twoWords = JSON.stringify({
  words: [
    {
      hanzi: "奶茶",
      pinyin: ["nai3", "cha2"],
      english: "milk tea",
      example: { hanzi: "我要奶茶。", pinyin: ["wo3", "yao4", "nai3", "cha2"], english: "I want milk tea." },
    },
    {
      hanzi: "吸管",
      pinyin: ["xi1", "guan3"],
      english: "straw",
      example: { hanzi: "我要一个吸管。", pinyin: ["wo3", "yao4", "yi2", "ge4", "xi1", "guan3"], english: "I want a straw." },
    },
  ],
});

beforeEach(() => {
  replies.length = 0;
  lookedUp.length = 0;
  consumeUsage.mockClear();
});

describe("generateSuggestions", () => {
  it("parses the model's JSON and grounds words and examples in one batch", async () => {
    replies.push(twoWords);
    const { suggestions, raw } = await generateSuggestions({ topic: "bubble tea", level: "hsk1-2", count: 6 });

    expect(consumeUsage).toHaveBeenCalledTimes(1);
    expect(lookedUp).toHaveLength(1); // one dictionary round trip for everything
    expect(raw.words).toHaveLength(2);

    expect(suggestions[0]).toMatchObject({
      hanzi: "奶茶",
      pinyin: "nǎi chá",
      status: "verified",
      example: { pinyin: "wǒ yào nǎi chá", check: "dictionary" },
      alreadySaved: false,
    });
    // yi2 (spoken tone) is corrected to the dictionary's yi1; the word is already in the bank
    expect(suggestions[1]).toMatchObject({
      hanzi: "吸管",
      example: { pinyin: "wǒ yào yī gè xī guǎn", check: "corrected" },
      alreadySaved: true,
    });
  });

  it("retries once when the reply doesn't match the schema", async () => {
    replies.push('{"words": "not a list"}', twoWords);
    const { suggestions } = await generateSuggestions({ topic: "bubble tea", level: "hsk1-2", count: 6 });
    expect(suggestions).toHaveLength(2);
  });

  it("gives up after the second bad reply", async () => {
    replies.push("not json", "still not json");
    await expect(generateSuggestions({ topic: "bubble tea", level: "hsk1-2", count: 6 })).rejects.toThrow();
  });

  it("keeps at most the requested number of words", async () => {
    const many = JSON.parse(twoWords);
    many.words = Array.from({ length: 8 }, () => many.words[0]);
    replies.push(JSON.stringify(many));
    const { suggestions } = await generateSuggestions({ topic: "bubble tea", level: "hsk1-2", count: 6 });
    expect(suggestions).toHaveLength(6);
  });

  it("doesn't call the model when the daily cap is reached", async () => {
    consumeUsage.mockRejectedValueOnce(new Error("Daily limit reached"));
    replies.push(twoWords);
    await expect(generateSuggestions({ topic: "x", level: "hsk1-2", count: 6 })).rejects.toThrow("Daily limit");
    expect(replies).toHaveLength(1); // reply never consumed
  });
});
