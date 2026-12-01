import { describe, expect, it } from "vitest";
import { buildEpisode, cleanQuiz, speakableLines, wordsInLine } from "./build";
import { buildEpisodePrompt } from "./prompt";
import type { EpisodeDraft, FocusWord } from "./schema";
import { endOfLocalDay, MAX_DUE, pickFocusWords, type WordWithCards } from "./select";

const now = new Date(2026, 11, 1, 9, 0); // Dec 1, 9:00 local
const endOfToday = endOfLocalDay(now);

function word(id: number, hanzi: string, cards: Partial<WordWithCards["cards"][number]>[]): WordWithCards {
  return {
    id,
    hanzi,
    pinyin: "x",
    english: hanzi,
    cards: cards.map((c) => ({ direction: "listen", state: 2, due: "2026-12-01T12:00:00", last_review: null, ...c })),
  };
}

describe("pickFocusWords", () => {
  it("takes due words (most overdue first), then new words in the order they were added", () => {
    const words = [
      word(1, "茶", [{ due: "2026-12-01T20:00:00" }]),
      word(2, "菜单", [{ due: "2026-11-28T08:00:00" }]),
      word(3, "点心", [{ state: 0 }]),
      word(4, "买单", [{ state: 0 }]),
      word(5, "饺子", [{ state: 0 }]),
    ];
    const picked = pickFocusWords(words, endOfToday);
    expect(picked.map((w) => `${w.hanzi}:${w.kind}`)).toEqual(["菜单:due", "茶:due", "点心:new", "买单:new"]);
  });

  it("tops up with recently studied words when few are due", () => {
    const words = [
      word(1, "茶", [{ due: "2026-12-01T20:00:00" }]),
      word(2, "菜单", [{ due: "2026-12-09T08:00:00", last_review: "2026-11-30T10:00:00" }]),
      word(3, "点心", [{ due: "2026-12-09T08:00:00", last_review: "2026-11-29T10:00:00" }]),
      word(4, "要", [{ due: "2026-12-09T08:00:00", last_review: "2026-12-01T08:00:00" }]),
      word(5, "包", [{ due: "2026-12-09T08:00:00", last_review: "2026-11-01T08:00:00" }]),
    ];
    const picked = pickFocusWords(words, endOfToday);
    expect(picked.map((w) => `${w.hanzi}:${w.kind}`)).toEqual(["茶:due", "要:recent", "菜单:recent", "点心:recent"]);
  });

  it("counts a word as due when either card is due, and ignores cards not started", () => {
    const words = [word(1, "茶", [{ due: "2026-12-20T00:00:00" }, { direction: "speak", due: "2026-12-01T10:00:00" }])];
    expect(pickFocusWords(words, endOfToday)[0].kind).toBe("due");
    const unstarted = [word(2, "菜单", [{ due: "2026-12-20T00:00:00" }, { direction: "speak", state: 0, due: "2026-11-01T00:00:00" }])];
    expect(pickFocusWords(unstarted, endOfToday)[0].kind).toBe("recent");
  });

  it(`caps due words at ${MAX_DUE}`, () => {
    const words = Array.from({ length: 12 }, (_, i) => word(i + 1, `字${i}`, [{ due: "2026-11-30T00:00:00" }]));
    expect(pickFocusWords(words, endOfToday)).toHaveLength(MAX_DUE);
  });

  it("returns nothing when there are no words", () => {
    expect(pickFocusWords([], endOfToday)).toEqual([]);
  });
});

const focus: FocusWord[] = [
  { id: 1, hanzi: "点心", pinyin: "diǎn xin", english: "dim sum", kind: "due" },
  { id: 2, hanzi: "买单", pinyin: "mǎi dān", english: "pay the bill", kind: "new" },
  { id: 3, hanzi: "茶", pinyin: "chá", english: "tea", kind: "recent" },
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
      draft,
      lines,
      pinyin: ["nǐ hǎo yào hē chá ma", "yào wǒ hái xiǎng chī diǎn xin", "fú wù yuán mǎi dān"],
      words: focus,
      random: () => 0.5,
    });
    expect(episode.title).toBe("Lunch at the tea house");
    expect(episode.speakers).toEqual({ A: "Waiter", B: "You" });
    expect(episode.lines.map((l) => [l.speaker, l.pinyin, l.wordIds])).toEqual([
      ["A", "nǐ hǎo yào hē chá ma", [3]],
      ["B", "yào wǒ hái xiǎng chī diǎn xin", [1]],
      ["B", "fú wù yuán mǎi dān", [2]],
    ]);
  });
});

describe("buildEpisodePrompt", () => {
  it("lists the level and each focus word with why it's there", () => {
    const prompt = buildEpisodePrompt(focus, "hsk1-2");
    expect(prompt).toContain("Beginner (HSK 1–2)");
    expect(prompt).toContain("- 点心 (diǎn xin): dim sum [due]");
    expect(prompt).toContain("- 买单 (mǎi dān): pay the bill [new]");
  });
});
