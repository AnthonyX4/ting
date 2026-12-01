import { MockSpeechModelV4 } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CedictEntry } from "@/lib/dictionary/types";
import { nativeKey, ttsKey } from "./keys";

/**
 * getAudio() with the network parts replaced: a mock speech model instead of
 * OpenAI, an in-memory store instead of Supabase, a stubbed fetch for audio-cmn.
 */

vi.mock("server-only", () => ({}));

const ttsCalls: string[] = [];
const ttsVoices: (string | undefined)[] = [];
const speechModel = new MockSpeechModelV4({
  doGenerate: async (options) => {
    ttsCalls.push(options.text);
    ttsVoices.push(options.voice);
    return {
      audio: new Uint8Array([1, 2, 3]),
      warnings: [],
      response: { timestamp: new Date(), modelId: "mock", headers: {} },
    };
  },
});
vi.mock("@/lib/ai", () => ({ SPEECH_MODEL: speechModel }));

const consumeUsage = vi.fn(async () => 1);
vi.mock("@/lib/usage", async () => {
  class UsageLimitError extends Error {}
  return { consumeUsage: () => consumeUsage(), UsageLimitError };
});

const entries: Record<string, CedictEntry[]> = {
  奶茶: [{ id: 1, simplified: "奶茶", traditional: "奶茶", pinyin: "nai3 cha2", definitions: ["milk tea"] }],
  行: [
    { id: 2, simplified: "行", traditional: "行", pinyin: "xing2", definitions: ["to walk"] },
    { id: 3, simplified: "行", traditional: "行", pinyin: "hang2", definitions: ["row"] },
  ],
};
vi.mock("@/lib/dictionary/lookup", () => ({
  lookupEntries: async (keys: string[]) => new Map(keys.flatMap((k) => (entries[k] ? [[k, entries[k]]] : []))),
}));

// In-memory stand-in for audio_assets + the Storage bucket
const stored = new Map<string, { source: string; bytes: Uint8Array }>();
vi.mock("./store", () => ({
  findAsset: async (hashes: string[]) => {
    const hash = hashes.find((h) => stored.has(h));
    return hash ? { hash, source: stored.get(hash)!.source, storage_path: `x/${hash}.mp3` } : null;
  },
  readAsset: async (asset: { hash: string }) => stored.get(asset.hash)!.bytes,
  saveAsset: async (hash: string, _text: string, source: string, bytes: Uint8Array) => {
    stored.set(hash, { source, bytes });
  },
}));

const nativeFiles = new Set(["奶茶", "行"]); // audio-cmn has recordings for these
const fetchMock = vi.fn(async (url: string) => {
  const text = decodeURIComponent(url).match(/cmn-(.+)\.mp3$/)?.[1] ?? "";
  return nativeFiles.has(text) ? new Response(new Uint8Array([9, 9])) : new Response("not found", { status: 404 });
});
vi.stubGlobal("fetch", fetchMock);

const { getAudio, warmAudio } = await import("./service");

beforeEach(() => {
  stored.clear();
  ttsCalls.length = 0;
  ttsVoices.length = 0;
  fetchMock.mockClear();
  consumeUsage.mockClear();
});

describe("getAudio", () => {
  it("uses the native recording for a single-reading word, and caches it", async () => {
    expect(await getAudio("奶茶")).toEqual({ bytes: new Uint8Array([9, 9]), source: "native" });
    expect(stored.has(nativeKey("奶茶"))).toBe(true);
    expect(ttsCalls).toEqual([]);
    expect(consumeUsage).not.toHaveBeenCalled(); // native audio is free
  });

  it("serves the cache the second time, without network calls", async () => {
    await getAudio("奶茶");
    fetchMock.mockClear();
    expect((await getAudio("奶茶")).source).toBe("native");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses TTS for a word with two readings, even if a native file exists", async () => {
    expect((await getAudio("行")).source).toBe("tts");
    expect(fetchMock).not.toHaveBeenCalled(); // the polyphone guard skips the download
    expect(ttsCalls).toEqual(["行"]);
    expect(stored.has(ttsKey("行"))).toBe(true);
  });

  it("uses TTS for sentences and counts it against the daily cap", async () => {
    expect((await getAudio(" 我要奶茶。 ")).source).toBe("tts");
    expect(ttsCalls).toEqual(["我要奶茶。"]); // trimmed
    expect(consumeUsage).toHaveBeenCalledTimes(1);
  });

  it("caches each voice separately (episode speaker B uses marin)", async () => {
    await getAudio("我要奶茶。", "marin");
    await getAudio("我要奶茶。");
    expect(ttsVoices).toEqual(["marin", "cedar"]);
    expect(stored.has(ttsKey("我要奶茶。", "marin"))).toBe(true);
    expect(stored.has(ttsKey("我要奶茶。"))).toBe(true);
  });

  it("doesn't call TTS when the cap is reached", async () => {
    consumeUsage.mockRejectedValueOnce(new Error("Daily limit reached"));
    await expect(getAudio("我要奶茶。")).rejects.toThrow("Daily limit");
    expect(ttsCalls).toEqual([]);
  });

  it("rejects text with no Chinese characters", async () => {
    await expect(getAudio("hello")).rejects.toThrow("Nothing to say");
  });
});

describe("warmAudio", () => {
  it("makes audio for each distinct text and skips non-Chinese text", async () => {
    await warmAudio(["奶茶", "奶茶", "我要奶茶。", "hello"]);
    expect([...stored.values()].map((v) => v.source).sort()).toEqual(["native", "tts"]);
  });
});
