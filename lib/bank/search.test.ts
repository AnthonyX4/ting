import { describe, expect, it } from "vitest";
import { groupByDeck, nextReview, searchFilter, wordStatus, type CardSummary } from "./search";

describe("searchFilter", () => {
  it("is null for an empty search", () => {
    expect(searchFilter("   ")).toBeNull();
  });

  it("English or toneless pinyin", () => {
    expect(searchFilter("tea")).toBe("english.ilike.*tea*,pinyin_plain.like.*tea*");
    expect(searchFilter("Nai Cha")).toBe("english.ilike.*nai cha*,pinyin_plain.like.*naicha*");
  });

  it("tone marks match tones exactly (and ignore spaces)", () => {
    expect(searchFilter("nǎi chá")).toBe("english.ilike.*nǎi chá*,pinyin_compact.like.*nǎichá*");
  });

  it("u also finds ü (stored as v), and ü itself becomes v", () => {
    expect(searchFilter("lu")).toBe("english.ilike.*lu*,pinyin_plain.like.*lu*,pinyin_plain.like.*lv*");
    expect(searchFilter("lü")).toBe("english.ilike.*lü*,pinyin_plain.like.*lv*");
  });

  it("characters search hanzi", () => {
    expect(searchFilter("奶茶")).toBe("english.ilike.*奶茶*,hanzi.like.*奶茶*");
  });

  it("strips characters that would change the PostgREST filter", () => {
    expect(searchFilter('tea),hanzi.eq.("x*')).toBe("english.ilike.*tea hanzi eq x*,pinyin_plain.like.*teahanzieqx*");
  });
});

const card = (direction: "listen" | "speak", state: number, due = "2026-12-09T12:00:00Z"): CardSummary => ({
  direction,
  state,
  due,
});
const now = new Date("2026-12-01T12:00:00Z");

describe("wordStatus", () => {
  it.each([
    [[card("listen", 0), card("speak", 0)], "New"],
    [[card("listen", 1), card("speak", 0)], "Learning"],
    [[card("listen", 2), card("speak", 3)], "Learning"],
    [[card("listen", 2), card("speak", 0)], "Review"],
    [[card("listen", 2), card("speak", 2)], "Review"],
  ] as const)("%j → %s", (cards, status) => {
    expect(wordStatus(cards)).toBe(status);
  });
});

describe("nextReview", () => {
  it("is null for an unstudied word", () => {
    expect(nextReview([card("listen", 0), card("speak", 0)], now)).toBeNull();
  });

  it("is the earliest due studied card", () => {
    expect(nextReview([card("listen", 2, "2026-12-09T12:00:00Z"), card("speak", 2, "2026-12-04T12:00:00Z")], now)).toBe("in 3d");
  });

  it("says Due now when overdue", () => {
    expect(nextReview([card("listen", 1, "2026-12-01T11:00:00Z")], now)).toBe("Due now");
  });
});

describe("groupByDeck", () => {
  const tea = { id: 2, name: "Bubble tea" };
  const dimSum = { id: 1, name: "Dim sum" };
  const w = (id: number, deck: typeof tea | null) => ({ id, deck });

  it("groups by deck in order of each deck's newest word, keeping word order", () => {
    const groups = groupByDeck([w(6, tea), w(5, dimSum), w(4, tea), w(3, null), w(2, dimSum)]);
    expect(groups.map((g) => g.deck?.name ?? "none")).toEqual(["Bubble tea", "Dim sum", "none"]);
    expect(groups[0].words.map((x) => x.id)).toEqual([6, 4]);
    expect(groups[1].words.map((x) => x.id)).toEqual([5, 2]);
  });

  it("is empty for no words", () => {
    expect(groupByDeck([])).toEqual([]);
  });

  it("appends requested decks that have no words, once", () => {
    const groups = groupByDeck([w(1, tea)], [tea, { id: 9, name: "Empty" }]);
    expect(groups.map((g) => [g.deck?.name, g.words.length])).toEqual([
      ["Bubble tea", 1],
      ["Empty", 0],
    ]);
  });
});
