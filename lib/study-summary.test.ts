import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ getSupabase: () => null }));
const { knownWords } = await import("./study-summary");

describe("knownWords", () => {
  it("counts a word only when both of its cards are in Review", () => {
    expect(knownWords([1, 1, 2, 2, 3])).toBe(2); // word 3 has only one card in Review
    expect(knownWords([])).toBe(0);
  });
});
