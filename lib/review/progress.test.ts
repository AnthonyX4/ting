import { describe, expect, it } from "vitest";
import { isProgressFilter, matchesProgress } from "./progress";

const now = new Date("2026-12-01T12:00:00Z");
const card = (state: number, due = "2026-12-05T00:00:00Z") => ({ state, due });

describe("matchesProgress", () => {
  it("due: a studied card is due now (an unstudied card doesn't count)", () => {
    expect(matchesProgress([card(2, "2026-12-01T08:00:00Z"), card(0)], "due", now)).toBe(true);
    expect(matchesProgress([card(0, "2026-11-01T00:00:00Z"), card(0)], "due", now)).toBe(false);
    expect(matchesProgress([card(2), card(2)], "due", now)).toBe(false);
  });

  it("new: nothing studied", () => {
    expect(matchesProgress([card(0), card(0)], "new", now)).toBe(true);
    expect(matchesProgress([card(1), card(0)], "new", now)).toBe(false);
  });

  it("known: both cards in Review", () => {
    expect(matchesProgress([card(2), card(2)], "known", now)).toBe(true);
    expect(matchesProgress([card(2), card(1)], "known", now)).toBe(false);
    expect(matchesProgress([card(2)], "known", now)).toBe(false);
  });

  it("recognizes the ?status= values", () => {
    expect(isProgressFilter("known")).toBe(true);
    expect(isProgressFilter("Review")).toBe(false);
    expect(isProgressFilter(undefined)).toBe(false);
  });
});
