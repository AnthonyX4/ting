"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { playAudio } from "@/components/play-button";
import { BigPlay, button, Kbd, panel, primaryButton, WordAnswer } from "@/components/reviewer";
import { useTutor } from "@/components/tutor-context";
import { ViewHeader } from "@/components/view-header";
import { answerPractice, shuffle, startPractice, type PracticeState } from "@/lib/review/practice";
import type { ReviewCard } from "@/lib/review/queue";

/**
 * Practice a deck (D26): every word as a hear → meaning card, any time.
 * Again brings the word back later in the round; Got it finishes it. Nothing is
 * saved, so the review schedule is untouched.
 * Keyboard: Space play · S slow · Enter reveal · 1 Again · 2 Got it.
 */

type Word = ReviewCard["word"];
const SLOW = 0.75;

export function Practice({ deck, words }: { deck: { id: number; name: string }; words: Word[] }) {
  const [state, setState] = useState<PracticeState>(() => startPractice(words.map((w) => w.id))); // shuffled by the page
  const [revealed, setRevealed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { setTarget } = useTutor();
  const word = words.find((w) => w.id === state.queue[0]); // undefined when the round is done

  const play = useCallback(
    (rate = 1) => {
      if (!word) return;
      setPlaying(true);
      playAudio(word.hanzi, rate, () => setPlaying(false)).catch((e: unknown) => {
        setPlaying(false);
        setError(e instanceof Error ? e.message : String(e));
      });
    },
    [word],
  );

  const reveal = useCallback(() => {
    if (!word || revealed) return;
    setRevealed(true);
    setTarget({ wordId: word.id, hanzi: word.hanzi, pinyin: word.pinyin, english: word.english }); // the tutor knows it now
  }, [word, revealed, setTarget]);

  const answer = useCallback(
    (gotIt: boolean) => {
      if (!revealed) return;
      setState((s) => answerPractice(s, gotIt));
      setRevealed(false);
      setTarget(null);
    },
    [revealed, setTarget],
  );

  function restart() {
    setState(startPractice(shuffle(words.map((w) => w.id)))); // a new order each round
    setRevealed(false);
  }

  // Each new word plays by itself (the first may wait for a click: browsers block sound until you interact).
  useEffect(() => {
    if (!word) return;
    const timer = setTimeout(() => play(), 250);
    return () => clearTimeout(timer);
  }, [word, play]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable]") || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === " ") {
        event.preventDefault();
        play();
      } else if (event.key === "s" || event.key === "S") {
        play(SLOW);
      } else if (event.key === "Enter") {
        event.preventDefault();
        reveal();
      } else if (event.key === "1") {
        answer(false);
      } else if (event.key === "2") {
        answer(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [play, reveal, answer]);

  const progress = `${state.done.length} of ${words.length} done${
    state.retried.length > 0 ? ` · ${state.retried.length} needed another try` : ""
  }`;
  const header = (
    <>
      <ViewHeader title={`Practice: ${deck.name}`} description={`${progress}. Practice doesn't change your review schedule.`} />
      <p className="-mt-2 mb-3 flex items-center gap-3 text-sm">
        <Link href={`/review?deck=${deck.id}`} className="text-accent hover:underline">
          Study (scheduled)
        </Link>
        <Link href="/decks" className="text-accent hover:underline">
          Decks
        </Link>
      </p>
    </>
  );

  if (!word) {
    const missed = words.filter((w) => state.retried.includes(w.id));
    return (
      <>
        {header}
        <div className={`${panel} flex flex-col items-center gap-3 px-[18px] py-12 text-center`}>
          <h2 className="text-xl">Round done</h2>
          <p className="text-muted">
            {missed.length === 0
              ? `All ${words.length} words right the first time.`
              : `${words.length - missed.length} of ${words.length} right the first time. Needed another try: ${missed
                  .map((w) => `${w.pinyin} (${w.english})`)
                  .join(", ")}.`}
          </p>
          <div className="flex gap-2.5">
            <button type="button" className={primaryButton} onClick={restart}>
              Practice again
            </button>
            <Link href="/decks" className={button}>
              Back to decks
            </Link>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      {header}
      <div className={`${panel} flex min-h-[430px] flex-col items-center gap-[18px] px-[clamp(16px,4vw,48px)] pt-7 pb-6 text-center`}>
        {!revealed && (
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

        {revealed && (
          <>
            <WordAnswer word={word} playing={playing} onPlay={() => play()} />
            <div className="grid w-[min(100%,360px)] grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => answer(false)}
                className="flex flex-col items-center gap-0.5 rounded-[10px] border border-line bg-surface px-1.5 py-2 hover:border-accent"
              >
                <b className="font-semibold text-bad">Again</b>
                <small className="text-muted">later this round</small>
                <Kbd>1</Kbd>
              </button>
              <button
                type="button"
                onClick={() => answer(true)}
                className="flex flex-col items-center gap-0.5 rounded-[10px] border border-line bg-surface px-1.5 py-2 hover:border-accent"
              >
                <b className="font-semibold text-ok">Got it</b>
                <small className="text-muted">done</small>
                <Kbd>2</Kbd>
              </button>
            </div>
          </>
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
            <Kbd>1</Kbd> again · <Kbd>2</Kbd> got it
          </span>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {error}
        </p>
      )}
    </>
  );
}
