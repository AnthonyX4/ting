"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useTransition, type ReactNode } from "react";
import { gradeAction } from "@/app/review/actions";
import { Pinyin } from "@/components/pinyin";
import { PlayButton, playAudio, preloadAudio } from "@/components/play-button";
import { useTutor } from "@/components/tutor-context";
import { ViewHeader } from "@/components/view-header";
import { formatInterval, GRADE_NAMES, SOURCE_NAMES, STATE_NAMES } from "@/lib/review/format";
import type { Queue, ReviewCard } from "@/lib/review/queue";
import type { GradeValue } from "@/lib/review/scheduler";

/**
 * One review session. Two card directions:
 *   listen  hear the word → recall the meaning → reveal → grade
 *   speak   see the English → say it aloud → reveal (plays the audio) → grade
 * Keyboard: Space play · S slow · Enter reveal · 1–4 grade.
 */

const SLOW = 0.75;
const GRADE_COLOR = ["", "text-bad", "text-warn", "text-ok", "text-accent"] as const;

const panel = "rounded-[14px] border border-line bg-surface";
const button = "rounded-lg border border-line bg-surface px-3.5 py-[7px] hover:border-accent";
const primaryButton = "rounded-lg border border-accent bg-accent px-3.5 py-[7px] font-semibold text-on-accent";

export function Reviewer({ initial }: { initial: Queue }) {
  const [queue, setQueue] = useState(initial);
  const [revealed, setRevealed] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [grading, startGrading] = useTransition();
  const { setTarget } = useTutor();
  const card = queue.card;

  const play = useCallback(
    (rate = 1) => {
      if (!card) return;
      setPlaying(true);
      playAudio(card.word.hanzi, rate, () => setPlaying(false)).catch((error: unknown) => {
        setPlaying(false);
        setMessage({ text: error instanceof Error ? error.message : String(error), error: true });
      });
    },
    [card],
  );

  const reveal = useCallback(() => {
    if (!card || revealed) return;
    setRevealed(true);
    // Only now tell the tutor the word, so it can't give away the answer first.
    setTarget({ wordId: card.word.id, hanzi: card.word.hanzi, pinyin: card.word.pinyin, english: card.word.english });
    if (card.direction === "speak") play(); // you said it: now hear it
  }, [card, revealed, play, setTarget]);

  const grade = useCallback(
    (value: GradeValue) => {
      if (!card || !revealed || grading) return;
      startGrading(async () => {
        const result = await gradeAction({ cardId: card.id, grade: value });
        if (!result.ok) {
          setMessage({ text: result.error, error: true });
          return;
        }
        setMessage({ text: `${GRADE_NAMES[value - 1]}: ${card.word.pinyin} comes back in ${card.intervals[value]}.` });
        setReviewed((n) => n + 1);
        setRevealed(false);
        setTarget(null); // next card: the tutor waits for the reveal
        setQueue(result.data);
      });
    },
    [card, revealed, grading, setTarget],
  );

  // A new card: play it if it's a listening card; otherwise fetch its audio for the reveal.
  // (The very first autoplay may be blocked by the browser until you press a key or click.)
  useEffect(() => {
    if (!card) return;
    if (card.direction === "listen") {
      const timer = setTimeout(() => play(), 250);
      return () => clearTimeout(timer);
    }
    preloadAudio(card.word.hanzi);
  }, [card, play]);

  // Keyboard shortcuts, except while typing (e.g. in the tutor box).
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable]") || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === " ") {
        event.preventDefault(); // don't scroll or press the focused button
        play();
      } else if (event.key === "s" || event.key === "S") {
        play(SLOW);
      } else if (event.key === "Enter") {
        event.preventDefault();
        reveal();
      } else if (["1", "2", "3", "4"].includes(event.key)) {
        grade(Number(event.key) as GradeValue);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [play, reveal, grade]);

  const summary = `${reviewed} reviewed · ${queue.due} due · ${queue.newLeft} new left today`;

  if (!card) {
    return (
      <>
        <ViewHeader title="Review" description={summary} />
        <div className={`${panel} flex flex-col items-center gap-3 px-[18px] py-12 text-center text-muted`}>
          <h2 className="text-xl text-ink">All caught up</h2>
          <p>
            {reviewed > 0 ? `You reviewed ${reviewed} card${reviewed === 1 ? "" : "s"}. ` : ""}
            {queue.nextDue
              ? `The next card is due in ${formatInterval(new Date(), new Date(queue.nextDue))}.`
              : "There are no cards yet."}
          </p>
          <Link href="/add" className={primaryButton}>
            Add words
          </Link>
          {message && !message.error && <p className="text-sm">{message.text}</p>}
        </div>
      </>
    );
  }

  return (
    <>
      <ViewHeader
        title="Review"
        description={`${summary}. ${card.direction === "listen" ? "Listen first, then check yourself." : "Say it out loud, then check yourself."}`}
      />
      <div
        className={`${panel} flex min-h-[430px] flex-col items-center gap-[18px] px-[clamp(16px,4vw,48px)] pt-7 pb-6 text-center`}
      >
        <CardMeta card={card} />

        {!revealed && card.direction === "listen" && (
          <>
            <BigPlay size="lg" playing={playing} onClick={() => play()} label="Play the word" />
            <p className="m-0 max-w-[46ch] text-muted">What does it mean? Say your answer in your head, then reveal.</p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button type="button" className={button} onClick={() => play(SLOW)}>
                Play slowly
              </button>
              <button type="button" className={primaryButton} onClick={reveal}>
                Reveal answer
              </button>
            </div>
          </>
        )}

        {!revealed && card.direction === "speak" && (
          <>
            <div className="font-display text-[44px] leading-tight">{card.word.english}</div>
            <p className="m-0 max-w-[46ch] text-muted">How do you say this in Mandarin? Try it out loud, then reveal to hear it.</p>
            <button type="button" className={primaryButton} onClick={reveal}>
              Reveal and play
            </button>
          </>
        )}

        {revealed && <Answer card={card} playing={playing} onPlay={() => play()} />}

        {revealed && (
          <div className="grid w-[min(100%,560px)] grid-cols-4 gap-2">
            {([1, 2, 3, 4] as const).map((value) => (
              <button
                key={value}
                type="button"
                disabled={grading}
                onClick={() => grade(value)}
                className="flex flex-col items-center gap-0.5 rounded-[10px] border border-line bg-surface px-1.5 py-2 hover:border-accent disabled:opacity-50"
              >
                <b className={`font-semibold ${GRADE_COLOR[value]}`}>{GRADE_NAMES[value - 1]}</b>
                <small className="tabular-nums text-muted">{card.intervals[value]}</small>
                <Kbd>{value}</Kbd>
              </button>
            ))}
          </div>
        )}

        <div className="mt-auto flex flex-wrap justify-center gap-3.5 text-[13px] text-muted">
          <span>
            <Kbd>Space</Kbd> play
          </span>
          <span>
            <Kbd>S</Kbd> slow
          </span>
          <span>
            <Kbd>Enter</Kbd> reveal
          </span>
          <span>
            <Kbd>1</Kbd>–<Kbd>4</Kbd> grade
          </span>
        </div>
      </div>
      {message && (
        <p role={message.error ? "alert" : "status"} className={`mt-3 text-sm ${message.error ? "text-bad" : "text-muted"}`}>
          {message.text}
        </p>
      )}
    </>
  );
}

function CardMeta({ card }: { card: ReviewCard }) {
  const state = STATE_NAMES[card.state] ?? "New";
  const pill =
    card.state === 0 ? "bg-accent-soft text-accent" : card.state === 2 ? "border border-current text-ok" : "border border-current text-warn";
  return (
    <div className="flex flex-wrap justify-center gap-1.5">
      <span className={`whitespace-nowrap rounded-full px-[9px] py-px text-xs ${pill}`}>{state}</span>
      <Chip>{card.direction === "listen" ? "Hear → meaning" : "English → say it"}</Chip>
      {card.word.deck && <Chip>{card.word.deck}</Chip>}
      <Chip>{SOURCE_NAMES[card.word.source] ?? card.word.source}</Chip>
    </div>
  );
}

function Answer({ card, playing, onPlay }: { card: ReviewCard; playing: boolean; onPlay: () => void }) {
  const { word } = card;
  return (
    <>
      <div className="flex flex-wrap items-center justify-center gap-4">
        <BigPlay size="md" playing={playing} onClick={onPlay} label="Play again" />
        <Pinyin text={word.pinyin} contours className="text-[40px] font-medium" />
      </div>
      <div className="font-display text-[26px]">{word.english}</div>
      {word.definitions.length > 0 && (
        <div className="-mt-3 max-w-[60ch] text-[13px] text-muted">Dictionary: {word.definitions.join("; ")}</div>
      )}
      <div className="text-lg text-muted">
        <span lang="zh" className="font-zh">
          {word.hanzi}
        </span>{" "}
        <Chip>characters</Chip>
      </div>
      {word.exampleHanzi && (
        <div className="flex w-[min(100%,520px)] items-center gap-3 border-t border-line pt-4 text-left">
          <PlayButton text={word.exampleHanzi} label="example sentence" />
          <div>
            {word.examplePinyin && <Pinyin text={word.examplePinyin} className="text-base" />}
            {word.exampleEnglish && <div className="text-sm text-muted">{word.exampleEnglish}</div>}
            <div lang="zh" className="font-zh text-sm text-muted">
              {word.exampleHanzi}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function BigPlay({ size, playing, onClick, label }: { size: "lg" | "md"; playing: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`relative grid flex-none place-items-center rounded-full bg-accent text-on-accent ${
        size === "lg" ? "size-[116px] [&_svg]:size-10" : "size-[72px] [&_svg]:size-7"
      }`}
    >
      {playing && (
        <span
          aria-hidden="true"
          className="absolute -inset-2 animate-ping rounded-full border-[3px] border-accent opacity-50 motion-reduce:animate-none"
        />
      )}
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />
        <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </button>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return (
    <span className="rounded border border-b-2 border-line bg-bg px-[5px] font-mono text-[11px] font-medium text-muted">{children}</span>
  );
}

function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-full border border-line px-[9px] py-px align-middle text-xs text-muted">
      {children}
    </span>
  );
}
