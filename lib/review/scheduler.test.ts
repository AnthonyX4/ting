import { describe, expect, it } from "vitest";
import { formatInterval } from "./format";
import { gradeCard, previewIntervals, toFsrsCard, type CardRow } from "./scheduler";

const now = new Date("2026-12-01T12:00:00Z");

// A fresh row, as the words_create_cards trigger inserts it.
const newCard: CardRow = {
  id: 7,
  due: "2026-11-30T20:00:00Z",
  stability: 0,
  difficulty: 0,
  scheduled_days: 0,
  learning_steps: 0,
  reps: 0,
  lapses: 0,
  state: 0,
  last_review: null,
};

const minutesFromNow = (iso: string) => Math.round((new Date(iso).getTime() - now.getTime()) / 60_000);

describe("gradeCard", () => {
  it("Good on a new card starts learning: next step in 10 minutes", () => {
    const { update, log } = gradeCard(newCard, 3, now);
    expect(update.state).toBe(1); // Learning
    expect(minutesFromNow(update.due)).toBe(10);
    expect(update.reps).toBe(1);
    expect(update.last_review).toBe(now.toISOString());
    // the log keeps the card's state BEFORE the review
    expect(log).toMatchObject({ card_id: 7, rating: 3, state: 0, reviewed_at: now.toISOString() });
  });

  it("Again comes back in a minute; Easy skips learning", () => {
    expect(minutesFromNow(gradeCard(newCard, 1, now).update.due)).toBe(1);
    const easy = gradeCard(newCard, 4, now).update;
    expect(easy.state).toBe(2); // Review
    expect(minutesFromNow(easy.due)).toBeGreaterThanOrEqual(24 * 60);
  });

  it("a forgotten review card counts a lapse and relearns", () => {
    const reviewCard: CardRow = {
      ...newCard,
      state: 2,
      stability: 10,
      difficulty: 5,
      reps: 5,
      scheduled_days: 10,
      due: now.toISOString(),
      last_review: "2026-11-21T12:00:00Z",
    };
    const { update } = gradeCard(reviewCard, 1, now);
    expect(update).toMatchObject({ state: 3, lapses: 1, reps: 6 });
  });

  it("round-trips through the ts-fsrs card shape", () => {
    const card = toFsrsCard({ ...newCard, last_review: "2026-11-28T12:00:00Z" }, now);
    expect(card.elapsed_days).toBe(3);
    expect(card.due).toEqual(new Date(newCard.due));
  });
});

describe("previewIntervals", () => {
  it("labels each grade button with what grading would schedule", () => {
    const intervals = previewIntervals(newCard, now);
    expect(intervals[1]).toBe("1m");
    expect(intervals[3]).toBe("10m");
    expect(intervals[4]).toMatch(/^\d+d$/);
    // and the preview matches what grading actually does (no fuzz)
    expect(formatInterval(now, new Date(gradeCard(newCard, 4, now).update.due))).toBe(intervals[4]);
  });
});

describe("formatInterval", () => {
  const after = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
  it.each([
    [0, "1m"],
    [10, "10m"],
    [90, "2h"],
    [60 * 24 * 3, "3d"],
    [60 * 24 * 65, "2mo"],
    [60 * 24 * 550, "1.5y"],
  ])("%i minutes → %s", (minutes, label) => {
    expect(formatInterval(now, after(minutes))).toBe(label);
  });
});
