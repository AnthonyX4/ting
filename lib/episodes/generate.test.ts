import { MockLanguageModelV4 } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Episode, EpisodeDraft } from "./schema";
import type { WordWithCards } from "./select";

/**
 * createEpisode() with the outside world replaced: a mock model instead of
 * OpenAI, in-memory words and episodes instead of Supabase, a stand-in for
 * the dictionary's sentence pinyin.
 */

vi.mock("server-only", () => ({}));

const draft: EpisodeDraft = {
  title: "At the tea house",
  speakers: { A: "Waiter", B: "You" },
  lines: [
    { speaker: "A", hanzi: "你要喝茶吗？", english: "Would you like tea?" },
    { speaker: "B", hanzi: "要，还要点心。", english: "Yes, and dim sum." },
  ],
  quiz: [{ question: "What does B order?", options: ["Tea and dim sum", "Only tea", "Noodles"], answerIndex: 0 }],
};
const prompts: string[] = [];
const model = new MockLanguageModelV4({
  doGenerate: async (options) => {
    prompts.push(JSON.stringify(options.prompt));
    return {
      content: [{ type: "text", text: JSON.stringify(draft) }],
      finishReason: { unified: "stop", raw: undefined },
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
        outputTokens: { total: 1, text: 1, reasoning: undefined },
      },
      warnings: [],
    };
  },
});
vi.mock("@/lib/ai", () => ({ TEXT_MODEL: model }));

const consumeUsage = vi.fn(async () => 1);
vi.mock("@/lib/usage", () => ({ consumeUsage: () => consumeUsage(), localDay: () => "2026-12-01" }));

vi.mock("@/lib/dictionary/lookup", () => ({
  sentencePinyin: async (texts: string[]) => texts.map((t) => `pinyin of ${t}`),
}));
vi.mock("@/lib/audio/service", () => ({ warmAudio: async () => {} }));

let words: WordWithCards[] = [];
let previousTitle: string | null = null;
const saved: Episode[] = [];
vi.mock("./store", () => ({
  getWordsWithCards: async () => words,
  getDecks: async () => [
    { id: 1, name: "Tea house" },
    { id: 2, name: "Groceries" },
  ],
  getLastEpisodeTitle: async () => previousTitle,
  getLevel: async () => "hsk1-2",
  saveEpisode: async (episode: Episode) => {
    saved.push(episode);
  },
}));

const { createEpisode, NoWordsError } = await import("./generate");

beforeEach(() => {
  prompts.length = 0;
  saved.length = 0;
  consumeUsage.mockClear();
  previousTitle = null;
  words = [
    {
      id: 7,
      deck_id: 1,
      hanzi: "茶",
      pinyin: "chá",
      english: "tea",
      cards: [{ direction: "listen", state: 2, due: "2026-11-30T09:00:00Z", last_review: null }],
    },
    {
      id: 9,
      deck_id: 1,
      hanzi: "点心",
      pinyin: "diǎn xin",
      english: "dim sum",
      cards: [{ direction: "listen", state: 0, due: "2026-11-30T09:00:00Z", last_review: null }],
    },
  ];
});

describe("createEpisode", () => {
  it("sends the deck and its words, uses dictionary pinyin and saves today's episode for the deck", async () => {
    previousTitle = "Ordering tea";
    const episode = await createEpisode(1, new Date(2026, 11, 1, 9));

    expect(prompts[0]).toContain("Deck (topic): Tea house");
    expect(prompts[0]).toContain('previous episode for this deck was \\"Ordering tea\\"'); // JSON-escaped quotes
    expect(prompts[0]).toContain("茶 (chá): tea [due]");
    expect(prompts[0]).toContain("点心 (diǎn xin): dim sum [new]");
    expect(consumeUsage).toHaveBeenCalledTimes(1);
    expect(episode.day).toBe("2026-12-01");
    expect(episode.deckId).toBe(1);
    expect(episode.lines.map((l) => [l.pinyin, l.wordIds])).toEqual([
      ["pinyin of 你要喝茶吗？", [7]],
      ["pinyin of 要，还要点心。", [9]],
    ]);
    expect(saved).toEqual([episode]);
  });

  it("stops before calling the model when the deck has no words", async () => {
    await expect(createEpisode(2)).rejects.toBeInstanceOf(NoWordsError);
    expect(consumeUsage).not.toHaveBeenCalled();
    expect(prompts).toEqual([]);
  });

  it("doesn't call the model when today's cap is used up", async () => {
    consumeUsage.mockRejectedValueOnce(new Error("Daily limit reached for episode"));
    await expect(createEpisode(1)).rejects.toThrow("Daily limit");
    expect(prompts).toEqual([]);
    expect(saved).toEqual([]);
  });
});
