import { describe, expect, it } from "vitest";
import type { CedictEntry } from "@/lib/dictionary/types";
import { hasSingleReading, isSpeakable, nativeKey, nativeUrl, ttsKey } from "./keys";

const entry = (pinyin: string, definitions = ["x"]): CedictEntry => ({ id: 1, simplified: "行", traditional: "行", pinyin, definitions });

describe("cache keys", () => {
  it("are 64-char hex hashes, different for native and TTS", () => {
    expect(ttsKey("奶茶")).toMatch(/^[0-9a-f]{64}$/);
    expect(ttsKey("奶茶")).not.toBe(nativeKey("奶茶"));
    expect(ttsKey("奶茶")).toBe(ttsKey("奶茶")); // deterministic: the same text hits the cache
    expect(ttsKey("奶茶")).not.toBe(ttsKey("吸管"));
    expect(ttsKey("奶茶", "cedar")).toBe(ttsKey("奶茶")); // cedar is the default: existing audio stays cached
    expect(ttsKey("奶茶", "marin")).not.toBe(ttsKey("奶茶"));
  });

  it("builds the audio-cmn URL with the characters encoded", () => {
    expect(nativeUrl("名字")).toBe(
      "https://raw.githubusercontent.com/hugolpz/audio-cmn/master/64k/hsk/cmn-%E5%90%8D%E5%AD%97.mp3",
    );
  });
});

describe("isSpeakable", () => {
  it.each([
    ["奶茶", true],
    ["我要奶茶。", true],
    ["", false],
    ["hello", false],
    ["好".repeat(61), false],
  ])("%s → %s", (text, expected) => {
    expect(isSpeakable(text)).toBe(expected);
  });
});

describe("hasSingleReading", () => {
  it("is true for one reading (proper nouns ignored)", () => {
    expect(hasSingleReading([entry("nai3 cha2")])).toBe(true);
    expect(hasSingleReading([entry("Hang2"), entry("hang2")])).toBe(true);
    expect(hasSingleReading([entry("hao3"), entry("hao3", ["variant"])])).toBe(true);
  });

  it("is false for several readings or none (the native file could be either)", () => {
    expect(hasSingleReading([entry("xing2"), entry("hang2")])).toBe(false);
    expect(hasSingleReading([])).toBe(false);
  });
});
