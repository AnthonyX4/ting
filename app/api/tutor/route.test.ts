import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * POST /api/tutor end to end with a mock model: request validation, the daily
 * cap, the instructions the model receives, and the streamed reply.
 */

vi.mock("server-only", () => ({}));

let lastPrompt: unknown = null;
const model = new MockLanguageModelV4({
  doStream: async (options) => {
    lastPrompt = options.prompt;
    return {
      stream: simulateReadableStream({
        chunks: [
          { type: "text-start", id: "t" },
          { type: "text-delta", id: "t", delta: "Try: " },
          { type: "text-delta", id: "t", delta: "[[zh: 我们买单 | We'll pay]]" },
          { type: "text-end", id: "t" },
          {
            type: "finish",
            finishReason: { unified: "stop", raw: undefined },
            usage: {
              inputTokens: { total: 5, noCache: 5, cacheRead: undefined, cacheWrite: undefined },
              outputTokens: { total: 5, text: 5, reasoning: undefined },
            },
          },
        ],
      }),
    };
  },
});
vi.mock("@/lib/ai", () => ({ TEXT_MODEL: model }));

const consumeUsage = vi.fn(async () => 1);
vi.mock("@/lib/usage", () => {
  class UsageLimitError extends Error {
    constructor(endpoint: string) {
      super(`Daily limit reached for ${endpoint}`);
    }
  }
  return { consumeUsage: () => consumeUsage(), UsageLimitError };
});

const loadTutorContext = vi.fn(async (wordId: number | null) => ({
  word: wordId
    ? { hanzi: "买单", pinyin: "mǎi dān", english: "pay the bill", definitions: ["to pay the bill"], exampleHanzi: null, exampleEnglish: null }
    : null,
  knownWords: [{ hanzi: "茶", pinyin: "chá", english: "tea" }],
}));
vi.mock("@/lib/tutor/context", () => ({ loadTutorContext: (id: number | null) => loadTutorContext(id) }));

const { POST } = await import("./route");

const userMessage = { id: "m1", role: "user", parts: [{ type: "text", text: "Break down the tones." }] };
const post = (body: unknown) =>
  POST(new Request("http://localhost/api/tutor", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  lastPrompt = null;
  consumeUsage.mockClear();
  loadTutorContext.mockClear();
});

describe("POST /api/tutor", () => {
  it("streams the reply, with the current word and known words in the instructions", async () => {
    const response = await post({ messages: [userMessage], wordId: 7 });
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).toContain("[[zh: 我们买单 | We'll pay]]");

    expect(loadTutorContext).toHaveBeenCalledWith(7);
    expect(consumeUsage).toHaveBeenCalledTimes(1);
    const prompt = JSON.stringify(lastPrompt);
    expect(prompt).toContain("买单 (mǎi dān): pay the bill");
    expect(prompt).toContain("茶 chá: tea");
    expect(prompt).toContain("Break down the tones.");
  });

  it("works without a card (general questions)", async () => {
    const response = await post({ messages: [userMessage], wordId: null });
    expect(response.status).toBe(200);
    await response.text(); // the model is only called once the stream is read
    expect(JSON.stringify(lastPrompt)).toContain("No card is selected");
  });

  it("returns 429 at the daily cap, without calling the model", async () => {
    const { UsageLimitError } = await import("@/lib/usage");
    consumeUsage.mockRejectedValueOnce(new UsageLimitError("tutor"));
    const response = await post({ messages: [userMessage], wordId: null });
    expect(response.status).toBe(429);
    expect(await response.text()).toContain("Daily limit");
    expect(lastPrompt).toBeNull();
  });

  it("rejects a malformed request", async () => {
    expect((await post({ messages: [] })).status).toBe(400);
    expect((await post({ messages: [{ nope: true }], wordId: null })).status).toBe(400);
  });
});
