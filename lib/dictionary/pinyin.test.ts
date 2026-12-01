import { describe, expect, it } from "vitest";
import { toCanonical, toToneMarks } from "./pinyin";

describe("toCanonical", () => {
  // Test vectors: [input, expected canonical form]
  it.each([
    ["han4 zi4", "han4 zi4"], // already canonical
    ["Bei3 jing1", "bei3 jing1"], // CC-CEDICT capitalizes proper nouns
    ["lu:4", "lv4"], // CC-CEDICT's ü
    ["lü4", "lv4"], // pinyin-pro's ü
    ["lǜ", "lv4"], // tone mark on ü
    ["hàn zì", "han4 zi4"], // tone marks, one syllable per word
    ["hàn zì", "han4 zi4"], // same text with combining accents (looks identical, different bytes)
    ["ma1 ma", "ma1 ma5"], // missing tone number = neutral tone
    ["ma1 ma0", "ma1 ma5"], // pinyin-pro writes the neutral tone as 0
    ["yi1 dian3 r5", "yi1 dian3 r5"], // erhua syllable
    ["  ni3   hao3 ", "ni3 hao3"], // extra spaces
    ["xi1'an1", "xi1 an1"], // apostrophe between syllables
  ])("%s → %s", (input, expected) => {
    expect(toCanonical(input)).toBe(expected);
  });

  it("accepts an array of syllables (the LLM's structured output)", () => {
    expect(toCanonical(["Ma1", "ma"])).toBe("ma1 ma5");
  });
});

describe("toToneMarks", () => {
  it.each([
    ["han4 zi4", "hàn zì"],
    ["lu:4", "lǜ"],
    ["Lu:3", "Lǚ"], // keeps CC-CEDICT's capital
    ["ma1 ma5", "mā ma"], // neutral tone gets no mark
    ["Bei3 jing1", "Běi jīng"],
    ["yi1 dian3 r5", "yī diǎn r"],
  ])("%s → %s", (input, expected) => {
    expect(toToneMarks(input)).toBe(expected);
  });
});
