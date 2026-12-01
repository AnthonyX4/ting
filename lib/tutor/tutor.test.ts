import { describe, expect, it } from "vitest";
import { buildInstructions } from "./prompt";
import { parseReply } from "./say";

describe("parseReply", () => {
  it("splits text and say blocks", () => {
    expect(parseReply("Try this: [[zh: 我想喝茶 | I'd like some tea]] Easy!")).toEqual([
      { type: "text", text: "Try this:" },
      { type: "say", hanzi: "我想喝茶", english: "I'd like some tea" },
      { type: "text", text: "Easy!" },
    ]);
  });

  it("allows a block without English and loose spacing", () => {
    expect(parseReply("[[ zh:买单 ]]")).toEqual([{ type: "say", hanzi: "买单", english: "" }]);
  });

  it("hides a block that is still streaming in", () => {
    expect(parseReply("Say it like this: [[zh: 我想")).toEqual([{ type: "text", text: "Say it like this:" }]);
  });

  it("drops punctuation left dangling after a box", () => {
    expect(parseReply("[[zh: 点心 | dim sum]]: diǎn is a third tone.")).toEqual([
      { type: "say", hanzi: "点心", english: "dim sum" },
      { type: "text", text: "diǎn is a third tone." },
    ]);
  });

  it("leaves ordinary text alone", () => {
    expect(parseReply("mǎi is a third tone.")).toEqual([{ type: "text", text: "mǎi is a third tone." }]);
  });
});

describe("buildInstructions", () => {
  const word = {
    hanzi: "买单",
    pinyin: "mǎi dān",
    english: "pay the bill",
    definitions: ["to pay the bill"],
    exampleHanzi: "我们买单。",
    exampleEnglish: "We'll pay the bill.",
  };

  it("includes the rules, the current card and the known words", () => {
    const text = buildInstructions({ word, knownWords: [{ hanzi: "茶", pinyin: "chá", english: "tea" }] });
    expect(text).toContain("[[zh: 汉字 | English meaning]]");
    expect(text).toContain("- 买单 (mǎi dān): pay the bill");
    expect(text).toContain("Dictionary (CC-CEDICT): to pay the bill");
    expect(text).toContain("茶 chá: tea");
  });

  it("says when there's no card and no known words", () => {
    const text = buildInstructions({ word: null, knownWords: [] });
    expect(text).toContain("No card is selected");
    expect(text).toContain("hasn't studied any words");
  });
});
