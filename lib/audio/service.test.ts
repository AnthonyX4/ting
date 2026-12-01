import { MockSpeechModelV4 } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CedictEntry } from "@/lib/dictionary/types";
import { dialogueKey, nativeKey, ttsKey } from "./keys";

/**
 * getAudio() with the network parts replaced: a mock speech model instead of
 * OpenAI, an in-memory store instead of Supabase, a stubbed fetch for audio-cmn.
 */

vi.mock("server-only", () => ({}));

const ttsCalls: string[] = [];
const ttsVoices: (string | undefined)[] = [];
const ttsLanguages: (string | undefined)[] = [];
let lastProviderOptions: unknown;
const speechModel = new MockSpeechModelV4({
  doGenerate: async (options) => {
    ttsCalls.push(options.text);
    ttsVoices.push(options.voice);
    ttsLanguages.push(options.language);
    lastProviderOptions = options.providerOptions;
    return {
      audio: new Uint8Array([1, 2, 3]),
      warnings: [],
      response: { timestamp: new Date(), modelId: "mock", headers: {} },
    };
  },
});
let provider = "openai"; // the TTS_PROVIDER setting, switched in one test
vi.mock("@/lib/ai", () => ({
  SPEECH_MODEL: speechModel,
  get TTS_PROVIDER() {
    return provider;
  },
}));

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
const stored = new Map<string, { source: string; bytes: Uint8Array; format: string }>();
vi.mock("./store", () => ({
  findAsset: async (hashes: string[]) => {
    const hash = hashes.find((h) => stored.has(h));
    return hash ? { hash, source: stored.get(hash)!.source, storage_path: `x/${hash}.${stored.get(hash)!.format}` } : null;
  },
  readAsset: async (asset: { hash: string }) => stored.get(asset.hash)!.bytes,
  saveAsset: async (hash: string, _text: string, source: string, bytes: Uint8Array, format: string) => {
    stored.set(hash, { source, bytes, format });
  },
}));

const nativeFiles = new Set(["奶茶", "行"]); // audio-cmn has recordings for these
const fetchMock = vi.fn(async (url: string) => {
  const text = decodeURIComponent(url).match(/cmn-(.+)\.mp3$/)?.[1] ?? "";
  return nativeFiles.has(text) ? new Response(new Uint8Array([9, 9])) : new Response("not found", { status: 404 });
});
vi.stubGlobal("fetch", fetchMock);

const { DialogueNotSupportedError, getAudio, getDialogueAudio, warmAudio } = await import("./service");

beforeEach(() => {
  stored.clear();
  ttsCalls.length = 0;
  ttsVoices.length = 0;
  ttsLanguages.length = 0;
  provider = "openai";
  fetchMock.mockClear();
  consumeUsage.mockClear();
});

describe("getAudio", () => {
  it("uses the native recording for a single-reading word, and caches it", async () => {
    expect(await getAudio("奶茶")).toEqual({ bytes: new Uint8Array([9, 9]), source: "native", mime: "audio/mpeg" });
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

  it("caches each voice separately (episode speaker B uses the second voice)", async () => {
    await getAudio("我要奶茶。", "second");
    await getAudio("我要奶茶。");
    expect(ttsVoices).toEqual(["marin", "cedar"]);
    expect(stored.has(ttsKey("我要奶茶。", "openai", "second"))).toBe(true);
    expect(stored.has(ttsKey("我要奶茶。"))).toBe(true);
  });

  it("after switching to Google: reuses OpenAI audio, makes new audio as wav in the Gemini voice", async () => {
    await getAudio("我要奶茶。"); // made with OpenAI
    provider = "google";
    expect((await getAudio("我要奶茶。")).mime).toBe("audio/mpeg"); // still the cached OpenAI file
    const fresh = await getAudio("我要喝茶。");
    expect(fresh.mime).toBe("audio/wav");
    expect(ttsVoices).toEqual(["cedar", "Kore"]);
    expect(ttsLanguages).toEqual([undefined, "cmn-CN"]);
    expect(stored.has(ttsKey("我要喝茶。", "google"))).toBe(true);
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

describe("getDialogueAudio", () => {
  const turns = [
    { role: "main" as const, text: "你要什么？" },
    { role: "second" as const, text: "我要奶茶。" },
  ];

  it("speaks the whole dialogue in one Gemini request, one voice per speaker, then caches it", async () => {
    provider = "google";
    const audio = await getDialogueAudio(turns);
    expect(audio.mime).toBe("audio/wav");
    expect(ttsCalls).toEqual([""]); // the transcript is in the turns, not the text
    expect(lastProviderOptions).toEqual({
      google: {
        multiSpeakerVoiceConfig: {
          speakerVoiceConfigs: [
            { speaker: "main", voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } },
            { speaker: "second", voiceConfig: { prebuiltVoiceConfig: { voiceName: "Charon" } } },
          ],
        },
        turns: [
          { text: "你要什么？", speechMetadata: { speaker: "main" } },
          { text: "我要奶茶。", speechMetadata: { speaker: "second" } },
        ],
      },
    });
    expect(stored.has(dialogueKey(turns))).toBe(true);

    await getDialogueAudio(turns);
    expect(ttsCalls).toHaveLength(1); // second time from the cache
  });

  it("says so when the provider can't do dialogues (OpenAI), without calling it", async () => {
    await expect(getDialogueAudio(turns)).rejects.toBeInstanceOf(DialogueNotSupportedError);
    expect(ttsCalls).toEqual([]);
  });
});
