import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ getSupabase: () => null }));
const { countWords } = await import("./study-summary");

const now = new Date("2026-12-01T12:00:00Z");
const card = (word_id: number, state: number, due = "2026-12-05T00:00:00Z") => ({ word_id, state, due });

describe("countWords", () => {
  it("counts words, not cards", () => {
    const cards = [
      card(1, 2), card(1, 2), //                      known: both cards in Review
      card(2, 0), card(2, 0), //                      new: nothing studied
      card(3, 2, "2026-12-01T08:00:00Z"), card(3, 0), // due: its listen card is due; say card not started
      card(4, 1, "2026-12-01T11:00:00Z"), card(4, 1, "2026-12-01T11:30:00Z"), // due once, though two cards are due
    ];
    expect(countWords(cards, now)).toEqual({ due: 2, new: 1, known: 1 });
  });

  it("doesn't count a word as known while one card is still learning", () => {
    expect(countWords([card(1, 2), card(1, 1)], now).known).toBe(0);
  });

  it("is all zero with no words", () => {
    expect(countWords([], now)).toEqual({ due: 0, new: 0, known: 0 });
  });
});
