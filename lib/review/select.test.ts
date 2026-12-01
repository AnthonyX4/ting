import { describe, expect, it } from "vitest";
import { eligibleNewCards, newCardsLeftToday, NEW_CARDS_PER_DAY, type CardBrief } from "./select";

const card = (id: number, word_id: number, direction: "listen" | "speak", state: number): CardBrief => ({
  id,
  word_id,
  direction,
  state,
});

describe("eligibleNewCards", () => {
  it("introduces listen cards first, in the order words were added", () => {
    const cards = [card(4, 2, "speak", 0), card(3, 2, "listen", 0), card(2, 1, "speak", 0), card(1, 1, "listen", 0)];
    expect(eligibleNewCards(cards).map((c) => c.id)).toEqual([1, 3]);
  });

  it("starts a word's speak card only after its listen card has graduated to Review", () => {
    const cards = [
      card(1, 1, "listen", 2), // graduated
      card(2, 1, "speak", 0),
      card(3, 2, "listen", 1), // still learning
      card(4, 2, "speak", 0),
    ];
    expect(eligibleNewCards(cards).map((c) => c.id)).toEqual([2]);
  });

  it("ignores cards that aren't new", () => {
    expect(eligibleNewCards([card(1, 1, "listen", 1), card(2, 1, "speak", 3)])).toEqual([]);
  });
});

describe("newCardsLeftToday", () => {
  it("counts down from the daily limit and never goes below zero", () => {
    expect(newCardsLeftToday(0)).toBe(NEW_CARDS_PER_DAY);
    expect(newCardsLeftToday(5)).toBe(NEW_CARDS_PER_DAY - 5);
    expect(newCardsLeftToday(99)).toBe(0);
  });
});
