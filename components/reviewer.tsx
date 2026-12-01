"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useTransition, type ReactNode } from "react";
import { gradeAction } from "@/app/review/actions";
import { Pinyin } from "@/components/pinyin";
import { PlayButton, playAudio, preloadAudio } from "@/components/play-button";
import { useTutor } from "@/components/tutor-context";
import { ViewHeader } from "@/components/view-header";
import { formatInterval, GRADE_NAMES, SOURCE_NAMES, STATE_NAMES } from "@/lib/review/format";
import type { Queue, ReviewCard, SessionPreview } from "@/lib/review/queue";
import type { GradeValue } from "@/lib/review/scheduler";

/**
 * One review session. Two card directions:
 *   listen  hear the word → recall the meaning → reveal → grade
 *   speak   see the English → say it aloud → reveal (plays the audio) → grade
 * Keyboard: Space play · S slow · Enter reveal · 1–4 grade.
 * A session opens on a preview (D25): how many cards are due, and the new words
 * with their answers, so you hear them before being tested. Enter starts.
 * With a deck (from the Decks page), only that deck's cards come up.
 */

const SLOW = 0.75;
const GRADE_COLOR = ["", "text-bad", "text-warn", "text-ok", "text-accent"] as const;

// Shared with components/practice.tsx, so practice looks like review.
export const panel = "rounded-[14px] border border-line bg-surface";
export const button = "rounded-lg border border-line bg-surface px-3.5 py-[7px] hover:border-accent";
export const primaryButton = "rounded-lg border border-accent bg-accent px-3.5 py-[7px] font-semibold text-on-accent";

type Deck = { id: number; name: string } | null;

export function Reviewer({ initial, preview, deck }: { initial: Queue; preview: SessionPreview; deck: Deck }) {
  const [queue, setQueue] = useState(initial);
  const [started, setStarted] = useState(false);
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
        const result = await gradeAction({ cardId: card.id, grade: value, deckId: deck?.id ?? null });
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
    [card, revealed, grading, setTarget, deck],
  );

  // A new card: play it if it's a listening card; otherwise fetch its audio for the reveal.
  // (The very first autoplay may be blocked by the browser until you press a key or click.)
  useEffect(() => {
    if (!card || !started) return;
    if (card.direction === "listen") {
      const timer = setTimeout(() => play(), 250);
      return () => clearTimeout(timer);
    }
    preloadAudio(card.word.hanzi);
  }, [card, started, play]);

  // Keyboard shortcuts, except while typing (e.g. in the tutor box).
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable]") || event.ctrlKey || event.metaKey || event.altKey) return;
      if (!started) {
        if (event.key === "Enter") {
          event.preventDefault();
          setStarted(true);
        }
        return; // the preview's play buttons are clicked, not keyed
      }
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
  }, [started, play, reveal, grade]);

  const summary = `${reviewed} reviewed · ${queue.due} cards due · ${queue.newLeft} new cards left today`;
  const title = deck ? `Review: ${deck.name}` : "Review";

  if (card && !started) {
    return <Preview title={title} deck={deck} preview={preview} onStart={() => setStarted(true)} />;
  }

  if (!card) {
    return (
      <>
        <ViewHeader title={title} description={summary} />
        {deck && <DeckLine deck={deck} />}
        <div className={`${panel} flex flex-col items-center gap-3 px-[18px] py-12 text-center text-muted`}>
          <h2 className="text-xl text-ink">All caught up</h2>
          <p>
            {reviewed > 0 ? `You reviewed ${reviewed} card${reviewed === 1 ? "" : "s"}. ` : ""}
            {queue.nextDue
              ? `The next card is due in ${formatInterval(new Date(), new Date(queue.nextDue))}.`
              : "There are no cards yet."}
          </p>
          {deck ? (
            <Link href={`/practice?deck=${deck.id}`} className={primaryButton}>
              Practice this deck anyway
            </Link>
          ) : (
            <Link href="/add" className={primaryButton}>
              Add words
            </Link>
          )}
          {deck && <p className="text-sm">Practice goes through every word and doesn&apos;t change the schedule.</p>}
          {message && !message.error && <p className="text-sm">{message.text}</p>}
        </div>
      </>
    );
  }

  return (
    <>
      <ViewHeader
        title={title}
        description={`${summary}. ${card.direction === "listen" ? "Listen first, then check yourself." : "Say it out loud, then check yourself."}`}
      />
      {deck && <DeckLine deck={deck} />}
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

        {revealed && <WordAnswer word={card.word} playing={playing} onPlay={() => play()} />}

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

/** "Studying one deck · All decks" under the title. */
function DeckLine({ deck }: { deck: NonNullable<Deck> }) {
  return (
    <p className="-mt-2 mb-3 flex items-center gap-2 text-sm text-muted">
      Studying only <span className="text-ink">{deck.name}</span>
      <Link href="/review" className="text-accent hover:underline">
        Review all decks
      </Link>
      <Link href="/decks" className="text-accent hover:underline">
        Decks
      </Link>
    </p>
  );
}

/** Before a session: the counts, and the new words with their answers (D25). */
function Preview({
  title,
  deck,
  preview,
  onStart,
}: {
  title: string;
  deck: Deck;
  preview: SessionPreview;
  onStart: () => void;
}) {
  const { due, newWords, newSpeakCards } = preview;
  const parts = [
    due > 0 && `${due} card${due === 1 ? "" : "s"} to review`,
    newWords.length > 0 && `${newWords.length} new word${newWords.length === 1 ? "" : "s"}`,
    newSpeakCards > 0 && `${newSpeakCards} word${newSpeakCards === 1 ? "" : "s"} to start saying`,
  ].filter(Boolean);
  return (
    <>
      <ViewHeader title={title} description={`Today: ${parts.join(" · ") || "a few cards"}. Look over the new words, then start.`} />
      {deck && <DeckLine deck={deck} />}
      <div className={`${panel} flex flex-col gap-4 p-[18px]`}>
        {newWords.length > 0 ? (
          <>
            <h2 className="text-lg">New words</h2>
            <ul className="flex flex-col divide-y divide-line">
              {newWords.map((word) => (
                <li key={word.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 py-3">
                  <PlayButton text={word.hanzi} label={word.pinyin} />
                  <div>
                    <div className="flex flex-wrap items-baseline gap-x-3">
                      <Pinyin text={word.pinyin} className="text-xl" />
                      <span>{word.english}</span>
                      <span lang="zh" className="font-zh text-sm text-muted">
                        {word.hanzi}
                      </span>
                    </div>
                    {word.exampleHanzi && (
                      <div className="mt-1.5 flex items-center gap-2 text-sm text-muted">
                        <PlayButton text={word.exampleHanzi} label="example sentence" size="sm" />
                        <span>
                          {word.examplePinyin && <Pinyin text={word.examplePinyin} />} {word.exampleEnglish}
                        </span>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-muted">No new words today: the session is only cards you&apos;ve seen before.</p>
        )}
        {due > 0 && (
          <p className="text-sm text-muted">
            {due === 1 ? "The card to review isn’t listed" : `The ${due} cards to review aren’t listed`}, so the review still tests
            your memory.
          </p>
        )}
        <div className="flex items-center gap-3">
          <button type="button" className={primaryButton} onClick={onStart}>
            Start review
          </button>
          <span className="text-[13px] text-muted">
            or press <Kbd>Enter</Kbd>
          </span>
        </div>
      </div>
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

/** The back of a card: pinyin, meaning, dictionary, characters, example. Also used by practice. */
export function WordAnswer({ word, playing, onPlay }: { word: ReviewCard["word"]; playing: boolean; onPlay: () => void }) {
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

export function BigPlay({ size, playing, onClick, label }: { size: "lg" | "md"; playing: boolean; onClick: () => void; label: string }) {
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

export function Kbd({ children }: { children: ReactNode }) {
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
