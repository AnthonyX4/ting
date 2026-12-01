import { describe, expect, it } from "vitest";
import { AGAIN_GAP, answerPractice, shuffle, startPractice } from "./practice";

describe("practice rounds", () => {
  it("Got it removes the word; the round ends when every word is done", () => {
    let state = startPractice([1, 2]);
    state = answerPractice(state, true);
    expect(state).toEqual({ queue: [2], done: [1], retried: [] });
    state = answerPractice(state, true);
    expect(state.queue).toEqual([]);
    expect(answerPractice(state, true)).toBe(state); // nothing left: no change
  });

  it(`Again brings the word back after ${AGAIN_GAP} others, or at the end of a short round`, () => {
    expect(answerPractice(startPractice([1, 2, 3, 4, 5, 6]), false).queue).toEqual([2, 3, 4, 1, 5, 6]);
    expect(answerPractice(startPractice([1, 2]), false).queue).toEqual([2, 1]);
  });

  it("remembers which words needed another try, once each", () => {
    let state = startPractice([1]);
    state = answerPractice(state, false);
    state = answerPractice(state, false);
    state = answerPractice(state, true);
    expect(state).toEqual({ queue: [], done: [1], retried: [1] });
  });

  it("shuffles without losing words", () => {
    const shuffled = shuffle([1, 2, 3, 4, 5], () => 0);
    expect([...shuffled].sort()).toEqual([1, 2, 3, 4, 5]);
    expect(shuffled).not.toEqual([1, 2, 3, 4, 5]);
  });
});
