import { describe, expect, it } from "vitest";
import type { CedictEntry } from "@/lib/dictionary/types";
import { createHash } from "node:crypto";
import { dialogueKey, hasSingleReading, isSpeakable, mimeType, nativeKey, nativeUrl, TTS_INSTRUCTIONS, ttsKey } from "./keys";

const entry = (pinyin: string, definitions = ["x"]): CedictEntry => ({ id: 1, simplified: "行", traditional: "行", pinyin, definitions });

describe("cache keys", () => {
  it("are 64-char hex hashes, different for native and TTS", () => {
    expect(ttsKey("奶茶")).toMatch(/^[0-9a-f]{64}$/);
    expect(ttsKey("奶茶")).not.toBe(nativeKey("奶茶"));
    expect(ttsKey("奶茶")).toBe(ttsKey("奶茶")); // deterministic: the same text hits the cache
    expect(ttsKey("奶茶")).not.toBe(ttsKey("吸管"));
    expect(ttsKey("奶茶", "openai", "second")).not.toBe(ttsKey("奶茶"));
    expect(ttsKey("奶茶", "google")).not.toBe(ttsKey("奶茶"));
  });

  it("keeps the step 5 key format, so audio already in the cache is still found", () => {
    const step5 = createHash("sha256").update(`tts|gpt-4o-mini-tts|cedar|${TTS_INSTRUCTIONS}|奶茶`).digest("hex");
    expect(ttsKey("奶茶", "openai", "main")).toBe(step5);
  });

  it("gives a dialogue a key that changes with any line or speaker", () => {
    const turns = [
      { role: "main" as const, text: "你好！" },
      { role: "second" as const, text: "你好。" },
    ];
    expect(dialogueKey(turns)).toMatch(/^[0-9a-f]{64}$/);
    expect(dialogueKey(turns)).toBe(dialogueKey([...turns]));
    expect(dialogueKey([turns[0], { ...turns[1], role: "main" }])).not.toBe(dialogueKey(turns));
    expect(dialogueKey([turns[0], { ...turns[1], text: "您好。" }])).not.toBe(dialogueKey(turns));
  });

  it("knows the file type from the stored path", () => {
    expect(mimeType("tts/abc.wav")).toBe("audio/wav");
    expect(mimeType("native/abc.mp3")).toBe("audio/mpeg");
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
