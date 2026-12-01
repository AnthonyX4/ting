"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { pinyinAction } from "@/app/tutor/actions";
import { Pinyin } from "@/components/pinyin";
import { PlayButton, playAudio } from "@/components/play-button";
import { useTutor, type TutorTarget } from "@/components/tutor-context";
import { parseReply } from "@/lib/tutor/say";

/**
 * Right column: the AI tutor. Streams replies from POST /api/tutor.
 * Each word gets a fresh conversation (the chat is keyed by word id).
 */

const transport = new DefaultChatTransport({ api: "/api/tutor" });

export function TutorPanel() {
  const { target } = useTutor();
  return (
    <aside aria-label="AI tutor" className="tutor flex min-h-0 flex-col border-l border-line bg-surface">
      <div className="border-b border-line px-[18px] pt-[18px] pb-3">
        <h2 className="text-lg">Tutor</h2>
        {target ? (
          <p className="mt-0.5 text-[13px] text-muted">
            About <Pinyin text={target.pinyin} /> <span lang="zh" className="font-zh">{target.hanzi}</span> · {target.english}
          </p>
        ) : (
          <p className="mt-0.5 text-[13px] text-muted">Reveal a card to ask about it, or ask anything about Mandarin.</p>
        )}
      </div>
      <TutorChat key={target?.wordId ?? "general"} target={target} />
    </aside>
  );
}

function TutorChat({ target }: { target: TutorTarget }) {
  const { messages, sendMessage, status, error } = useChat({ transport });
  const [input, setInput] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const busy = status === "submitted" || status === "streaming";

  // Keep the newest message in view while it streams in.
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, status]);

  function ask(text: string) {
    if (!text.trim() || busy) return;
    sendMessage({ text: text.trim() }, { body: { wordId: target?.wordId ?? null } });
    setInput("");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    ask(input);
  }

  const suggestions = target
    ? [
        { label: "Break down the tones", run: () => ask(`Break down the tones of ${target.hanzi}.`) },
        { label: "Another example", run: () => ask(`Give me another short example sentence with ${target.hanzi}.`) },
        { label: "Say it slower", run: () => playAudio(target.hanzi, 0.7).catch(() => {}) },
        {
          label: "How is it different from…",
          run: () => {
            setInput(`How is ${target.hanzi} different from `);
            document.getElementById("ask")?.focus(); // then type the other word
          },
        },
      ]
    : [{ label: "How do Mandarin tones work?", run: () => ask("How do the four Mandarin tones and the neutral tone work?") }];

  return (
    <>
      <div ref={listRef} className="flex flex-1 flex-col gap-3 overflow-y-auto px-[18px] py-4 text-sm" aria-live="polite">
        {messages.length === 0 && <p className="text-muted">Ask a question, or pick a suggestion below.</p>}
        {messages.map((message) => (
          <Message key={message.id} message={message} />
        ))}
        {status === "submitted" && <p className="text-muted">Thinking…</p>}
        {error && (
          <p role="alert" className="text-bad">
            {error.message || "The tutor couldn't answer."}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2 px-[18px] pb-3">
        {suggestions.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={s.run}
            disabled={busy && s.label !== "Say it slower"}
            className="rounded-full border border-dashed border-line px-3 py-[3px] text-[13px] text-muted hover:border-accent hover:text-accent disabled:opacity-50"
          >
            {s.label}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="flex gap-2 border-t border-line px-[18px] pt-3 pb-[18px]">
        <label htmlFor="ask" className="sr-only">
          Ask the tutor
        </label>
        <input
          id="ask"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={1000}
          placeholder={target ? `Ask about ${target.hanzi}…` : "Ask about Mandarin…"}
          className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-2.5 py-2"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="rounded-lg border border-accent bg-accent px-3.5 py-[7px] font-semibold text-on-accent disabled:opacity-50"
        >
          Ask
        </button>
      </form>
    </>
  );
}

function Message({ message }: { message: UIMessage }) {
  const text = message.parts.map((part) => (part.type === "text" ? part.text : "")).join("");
  if (message.role === "user") {
    return <p className="ml-6 self-end rounded-xl bg-accent-soft px-3 py-2 whitespace-pre-wrap">{text}</p>;
  }
  return (
    <div className="leading-relaxed">
      {parseReply(text).map((segment, i) =>
        segment.type === "text" ? (
          <span key={i} className="whitespace-pre-wrap">
            {segment.text}
          </span>
        ) : (
          <SayBlock key={i} hanzi={segment.hanzi} english={segment.english} />
        ),
      )}
    </div>
  );
}

/** Mandarin in a reply: play button, dictionary pinyin, English, characters. Ported from the prototype's "say" block. */
function SayBlock({ hanzi, english }: { hanzi: string; english: string }) {
  const pinyin = usePinyin(hanzi);
  return (
    <span className="my-1.5 flex items-center gap-2.5 rounded-[10px] border border-line bg-bg px-2.5 py-2">
      <PlayButton text={hanzi} label={english || hanzi} size="sm" />
      <span className="flex flex-col">
        {pinyin ? <Pinyin text={pinyin} className="text-base" /> : <span className="text-muted">…</span>}
        {english && <span className="text-[13px] text-muted">{english}</span>}
        <span lang="zh" className="font-zh text-[13px] text-muted">
          {hanzi}
        </span>
      </span>
    </span>
  );
}

// Pinyin requests from all say blocks rendered at about the same time go to the server in one batch.
type Batch = { texts: string[]; resolvers: ((pinyin: string | null) => void)[] };
const pinyinCache = new Map<string, Promise<string | null>>();
let openBatch: Batch | null = null;

function requestPinyin(text: string): Promise<string | null> {
  const cached = pinyinCache.get(text);
  if (cached) return cached;
  if (!openBatch) {
    const fresh: Batch = { texts: [], resolvers: [] };
    openBatch = fresh;
    setTimeout(() => sendBatch(fresh), 30);
  }
  const batch = openBatch;
  const promise = new Promise<string | null>((resolve) => {
    batch.texts.push(text);
    batch.resolvers.push(resolve);
  });
  pinyinCache.set(text, promise);
  return promise;
}

async function sendBatch(batch: Batch) {
  openBatch = null;
  const results = await pinyinAction(batch.texts).catch(() => null);
  batch.resolvers.forEach((resolve, i) => resolve(results?.[i] ?? null));
}

function usePinyin(hanzi: string): string | null {
  const [pinyin, setPinyin] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    requestPinyin(hanzi).then((value) => alive && setPinyin(value));
    return () => {
      alive = false;
    };
  }, [hanzi]);
  return pinyin;
}
