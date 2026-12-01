import { describe, expect, it } from "vitest";
import { buildPrompt, SYSTEM_PROMPT } from "./prompt";

describe("prompt", () => {
  it("includes the topic, level, count and the words to avoid", () => {
    const prompt = buildPrompt({ topic: "Ordering bubble tea", level: "hsk1-2", count: 6 }, ["奶茶", "吸管"]);
    expect(prompt).toContain("Topic or English words: Ordering bubble tea");
    expect(prompt).toContain("Level: Beginner (HSK 1–2)");
    expect(prompt).toContain("Number of words: 6");
    expect(prompt).toContain("Already saved (do not suggest): 奶茶、吸管");
  });

  it("leaves out the avoid list when nothing is saved yet", () => {
    expect(buildPrompt({ topic: "kitchen", level: "hsk3", count: 10 }, [])).not.toContain("Already saved");
  });

  it("asks for dictionary tones (grounding compares against CC-CEDICT)", () => {
    expect(SYSTEM_PROMPT).toContain("不 is always bu4");
  });
});
