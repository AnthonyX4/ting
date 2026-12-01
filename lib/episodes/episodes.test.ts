import { describe, expect, it } from "vitest";
import { buildEpisode, cleanQuiz, dialogueTurns, speakableLines, wordsInLine } from "./build";
import { buildEpisodePrompt } from "./prompt";
import type { EpisodeDraft, FocusWord } from "./schema";
import { lineAtFraction } from "./timing";
import { deckChoices, defaultDeck, endOfLocalDay, MAX_DECK_WORDS, pickEpisodeWords, type WordWithCards } from "./select";

const now = new Date(2026, 11, 1, 9, 0); // Dec 1, 9:00 local
const endOfToday = endOfLocalDay(now);
const DUE = "2026-12-01T12:00:00"; // due today
const LATER = "2026-12-20T00:00:00"; // studied, not due

function word(id: number, deck_id: number, hanzi: string, cards: Partial<WordWithCards["cards"][number]>[]): WordWithCards {
  return {
    id,
    deck_id,
    hanzi,
    pinyin: "x",
    english: hanzi,
    cards: cards.map((c) => ({ direction: "listen", state: 2, due: DUE, last_review: null, ...c })),
  };
}

// Deck 1 Dim Sum (studied), deck 2 Bubble tea (new), deck 3 Groceries (new, newest)
const dimSum = [
  word(1, 1, "点心", [{ due: LATER }]),
  word(2, 1, "菜单", [{ due: "2026-11-28T08:00:00" }]), // overdue
  word(3, 1, "买单", [{ due: DUE }]),
  word(4, 1, "茶", [{ due: LATER }, { direction: "speak", state: 0 }]),
];
const bubbleTea = [word(5, 2, "奶茶", [{ state: 0 }]), word(6, 2, "珍珠", [{ state: 0 }])];
const groceries = [word(7, 3, "苹果", [{ state: 0 }]), word(8, 3, "香蕉", [{ state: 0 }])];
const decks = [
  { id: 1, name: "Dim Sum" },
  { id: 2, name: "Bubble tea" },
  { id: 3, name: "Groceries" },
  { id: 4, name: "Empty" },
];

describe("deckChoices / defaultDeck", () => {
  it("counts each deck's due and new words, and leaves out empty decks", () => {
    const choices = deckChoices(decks, [...dimSum, ...bubbleTea, ...groceries], endOfToday);
    expect(choices.map((d) => [d.name, d.words, d.due, d.fresh])).toEqual([
      ["Dim Sum", 4, 2, 0],
      ["Bubble tea", 2, 0, 2],
      ["Groceries", 2, 0, 2],
    ]);
  });

  it("defaults to the deck with the most due words", () => {
    expect(defaultDeck(deckChoices(decks, [...dimSum, ...bubbleTea, ...groceries], endOfToday))?.name).toBe("Dim Sum");
  });

  it("with nothing due, defaults to the newest deck you haven't started", () => {
    const notDue = dimSum.map((w) => ({ ...w, cards: w.cards.map((c) => ({ ...c, due: LATER })) }));
    expect(defaultDeck(deckChoices(decks, [...notDue, ...bubbleTea, ...groceries], endOfToday))?.name).toBe("Groceries");
  });

  it("has no default without words", () => {
    expect(defaultDeck(deckChoices(decks, [], endOfToday))).toBeNull();
  });
});

describe("pickEpisodeWords", () => {
  it("takes the deck's due words (most overdue first), then new, then studied; plus due words from other decks as extras", () => {
    const picked = pickEpisodeWords(2, [...dimSum, ...bubbleTea, ...groceries], endOfToday);
    expect(picked.map((w) => `${w.hanzi}:${w.kind}`)).toEqual(["奶茶:new", "珍珠:new", "菜单:extra", "买单:extra"]);
  });

  it("orders a studied deck's words due → studied", () => {
    const picked = pickEpisodeWords(1, dimSum, endOfToday);
    expect(picked.map((w) => `${w.hanzi}:${w.kind}`)).toEqual(["菜单:due", "买单:due", "点心:studied", "茶:studied"]);
  });

  it(`caps a deck's words at ${MAX_DECK_WORDS}`, () => {
    const big = Array.from({ length: 12 }, (_, i) => word(i + 1, 1, `字${i}`, [{ state: 0 }]));
    expect(pickEpisodeWords(1, big, endOfToday)).toHaveLength(MAX_DECK_WORDS);
  });
});

const focus: FocusWord[] = [
  { id: 1, hanzi: "点心", pinyin: "diǎn xin", english: "dim sum", kind: "due" },
  { id: 2, hanzi: "买单", pinyin: "mǎi dān", english: "pay the bill", kind: "new" },
  { id: 3, hanzi: "茶", pinyin: "chá", english: "tea", kind: "studied" },
];

const draft: EpisodeDraft = {
  title: " Lunch at the tea house ",
  speakers: { A: "Waiter", B: "You" },
  lines: [
    { speaker: "A", hanzi: " 你好！要喝茶吗？ ", english: "Hi! Would you like tea?" },
    { speaker: "B", hanzi: "要。我还想吃点心。", english: "Yes. I'd also like dim sum." },
    { speaker: "B", hanzi: "OK!", english: "OK!" }, // no Chinese: can't be spoken, dropped
    { speaker: "B", hanzi: "服务员，买单！", english: "Waiter, the bill!" },
  ],
  quiz: [
    { question: "What does B want to eat?", options: ["Dim sum", "Noodles", "Rice"], answerIndex: 0 },
    { question: "Broken", options: ["Yes", "No"], answerIndex: 5 }, // dropped: answer out of range
    { question: "What does B ask for at the end?", options: ["Tea", "The bill", "Water"], answerIndex: 1 },
  ],
};

describe("building an episode", () => {
  it("keeps lines that can be spoken, trimmed", () => {
    expect(speakableLines(draft).map((l) => l.hanzi)).toEqual(["你好！要喝茶吗？", "要。我还想吃点心。", "服务员，买单！"]);
  });

  it("finds focus words in a line by their characters", () => {
    expect(wordsInLine("要。我还想吃点心，再来一壶茶。", focus)).toEqual([1, 3]);
    expect(wordsInLine("好的。", focus)).toEqual([]);
  });

  it("drops broken questions and keeps the right answer after shuffling", () => {
    const quiz = cleanQuiz(draft.quiz, () => 0); // random() = 0 moves the first option to the end
    expect(quiz).toHaveLength(2);
    for (const q of quiz) expect(["Dim sum", "The bill"]).toContain(q.options[q.answerIndex]);
    expect(quiz[0].options[0]).not.toBe("Dim sum");
  });

  it("puts it together with dictionary pinyin and word links", () => {
    const lines = speakableLines(draft);
    const episode = buildEpisode({
      day: "2026-12-01",
      deckId: 1,
      draft,
      lines,
      pinyin: ["nǐ hǎo yào hē chá ma", "yào wǒ hái xiǎng chī diǎn xin", "fú wù yuán mǎi dān"],
      words: focus,
      random: () => 0.5,
    });
    expect(episode.title).toBe("Lunch at the tea house");
    expect(episode.deckId).toBe(1);
    expect(episode.speakers).toEqual({ A: "Waiter", B: "You" });
    expect(episode.lines.map((l) => [l.speaker, l.pinyin, l.wordIds])).toEqual([
      ["A", "nǐ hǎo yào hē chá ma", [3]],
      ["B", "yào wǒ hái xiǎng chī diǎn xin", [1]],
      ["B", "fú wù yuán mǎi dān", [2]],
    ]);
  });
});

describe("buildEpisodePrompt", () => {
  it("gives the level, the deck as the topic and each word with why it's there", () => {
    const prompt = buildEpisodePrompt({ deckName: "Dim Sum", words: focus, level: "hsk1-2", previousTitle: null });
    expect(prompt).toContain("Beginner (HSK 1–2)");
    expect(prompt).toContain("Deck (topic): Dim Sum");
    expect(prompt).toContain("- 点心 (diǎn xin): dim sum [due]");
    expect(prompt).toContain("- 买单 (mǎi dān): pay the bill [new]");
    expect(prompt).not.toContain("previous episode");
  });

  it("asks for a different scene than the deck's previous episode", () => {
    const prompt = buildEpisodePrompt({ deckName: "Dim Sum", words: focus, level: "hsk1-2", previousTitle: "Ordering Dim Sum" });
    expect(prompt).toContain('The previous episode for this deck was "Ordering Dim Sum": choose a different situation');
  });
});

describe("whole-dialogue audio", () => {
  it("turns lines into dialogue turns: A in the main voice, B in the second", () => {
    expect(dialogueTurns([{ speaker: "A", hanzi: "你好！" }, { speaker: "B", hanzi: "你好。" }])).toEqual([
      { role: "main", text: "你好！" },
      { role: "second", text: "你好。" },
    ]);
  });

  it("estimates the playing line from how far the audio has got, by line length", () => {
    // weights: 2+3 = 5 and 7+3 = 10, so the first line is the first third
    const lines = [{ hanzi: "你好" }, { hanzi: "我要一杯奶茶" + "。" }];
    expect(lineAtFraction(lines, 0)).toBe(0);
    expect(lineAtFraction(lines, 0.3)).toBe(0);
    expect(lineAtFraction(lines, 0.4)).toBe(1);
    expect(lineAtFraction(lines, 1)).toBe(1);
    expect(lineAtFraction([], 0.5)).toBe(-1);
  });
});
