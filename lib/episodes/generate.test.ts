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
const saved: Episode[] = [];
vi.mock("./store", () => ({
  getWordsWithCards: async () => words,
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
  words = [
    {
      id: 7,
      hanzi: "茶",
      pinyin: "chá",
      english: "tea",
      cards: [{ direction: "listen", state: 2, due: "2026-11-30T09:00:00Z", last_review: null }],
    },
    {
      id: 9,
      hanzi: "点心",
      pinyin: "diǎn xin",
      english: "dim sum",
      cards: [{ direction: "listen", state: 0, due: "2026-11-30T09:00:00Z", last_review: null }],
    },
  ];
});

describe("createEpisode", () => {
  it("sends the focus words, uses dictionary pinyin and saves today's episode", async () => {
    const episode = await createEpisode(new Date(2026, 11, 1, 9));

    expect(prompts[0]).toContain("茶 (chá): tea [due]");
    expect(prompts[0]).toContain("点心 (diǎn xin): dim sum [new]");
    expect(consumeUsage).toHaveBeenCalledTimes(1);
    expect(episode.day).toBe("2026-12-01");
    expect(episode.lines.map((l) => [l.pinyin, l.wordIds])).toEqual([
      ["pinyin of 你要喝茶吗？", [7]],
      ["pinyin of 要，还要点心。", [9]],
    ]);
    expect(saved).toEqual([episode]);
  });

  it("stops before calling the model when there are no words", async () => {
    words = [];
    await expect(createEpisode()).rejects.toBeInstanceOf(NoWordsError);
    expect(consumeUsage).not.toHaveBeenCalled();
    expect(prompts).toEqual([]);
  });

  it("doesn't call the model when today's cap is used up", async () => {
    consumeUsage.mockRejectedValueOnce(new Error("Daily limit reached for episode"));
    await expect(createEpisode()).rejects.toThrow("Daily limit");
    expect(prompts).toEqual([]);
    expect(saved).toEqual([]);
  });
});
