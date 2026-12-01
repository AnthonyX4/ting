"use client";

import { useEffect, useRef, useState } from "react";
import { MakeEpisodeButton } from "@/components/make-episode-button";
import { Pinyin } from "@/components/pinyin";
import { loadAudio, PlayButton, playAudio, playSource, preloadAudio, stopAudio } from "@/components/play-button";
import { SPEAKER_VOICES, type Episode, type FocusWord } from "@/lib/episodes/schema";
import { lineAtFraction } from "@/lib/episodes/timing";

/**
 * Today's listening episode: play line by line or all at once, toggle the
 * help (pinyin, English, characters), then answer the quiz.
 * "Play all" plays the whole dialogue as one recording (Gemini two-speaker mode,
 * D24), highlighting the line it has probably reached; if that recording isn't
 * available (e.g. OpenAI voices) it plays the lines one by one instead.
 */

const GAP_MS = 600; // pause between lines in "Play all"
const SLOW_RATE = 0.8;

type Help = { pinyin: boolean; english: boolean; hanzi: boolean };

export function EpisodePlayer({ episode, deckName }: { episode: Episode; deckName: string }) {
  const [help, setHelp] = useState<Help>({ pinyin: true, english: false, hanzi: false });
  const [slow, setSlow] = useState(false);
  const [playing, setPlaying] = useState(-1); // index of the line "Play all" is on, -1 when stopped
  const [loading, setLoading] = useState(false); // fetching the whole-dialogue recording
  const [error, setError] = useState<string | null>(null);
  const run = useRef(0); // bumped to cancel a running "Play all"
  const slowRef = useRef(false); // read by "Play all" for each next line, so toggling Slower mid-play applies

  const words = new Map(episode.words.map((w) => [w.id, w]));
  const usedIds = new Set(episode.lines.flatMap((l) => l.wordIds));

  useEffect(() => {
    const runs = run;
    return () => {
      runs.current++; // leaving the page stops "Play all"
      stopAudio();
    };
  }, []);

  /** Play line i, then (if it played to the end) the next one after a short gap. */
  async function playFrom(i: number, id: number) {
    if (id !== run.current) return;
    if (i >= episode.lines.length) {
      setPlaying(-1);
      return;
    }
    setPlaying(i);
    const line = episode.lines[i];
    const next = episode.lines[i + 1];
    if (next) preloadAudio(next.hanzi, SPEAKER_VOICES[next.speaker]);
    try {
      await playAudio(
        line.hanzi,
        slowRef.current ? SLOW_RATE : 1,
        (finished) => {
          if (id !== run.current) return;
          if (finished) setTimeout(() => playFrom(i + 1, id), GAP_MS);
          else setPlaying(-1); // stopped, or another sound started
        },
        SPEAKER_VOICES[line.speaker],
      );
    } catch (e) {
      setPlaying(-1);
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  /** The whole dialogue as one recording; falls back to line by line if there isn't one. */
  async function playDialogue(id: number) {
    if (episode.deckId === null) return playFrom(0, id); // step 9 episodes have no deck
    const src = `/api/episode-audio?${new URLSearchParams({ deck: String(episode.deckId), day: episode.day })}`;
    setLoading(true);
    try {
      await loadAudio(src); // the first time, the server may need a few seconds to make it
    } catch {
      setLoading(false);
      return playFrom(0, id); // no dialogue recording: play the lines one by one
    }
    setLoading(false);
    if (id !== run.current) return; // stopped while loading
    setPlaying(0);
    await playSource(
      src,
      slowRef.current ? SLOW_RATE : 1,
      () => id === run.current && setPlaying(-1),
      (fraction) => id === run.current && setPlaying(lineAtFraction(episode.lines, fraction)),
    );
  }

  function togglePlayAll() {
    if (playing >= 0 || loading) {
      run.current++;
      stopAudio();
      setPlaying(-1);
      setLoading(false);
      return;
    }
    setError(null);
    run.current++;
    playDialogue(run.current).catch((e) => {
      setPlaying(-1);
      setError(e instanceof Error ? e.message : String(e));
    });
  }

  const toggles: { key: keyof Help; label: string }[] = [
    { key: "pinyin", label: "Pinyin" },
    { key: "english", label: "English" },
    { key: "hanzi", label: "Characters" },
  ];

  return (
    <section className="overflow-hidden rounded-[14px] border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3.5 border-b border-line p-[18px]">
        <div>
          <h2 className="text-xl">{episode.title}</h2>
          <p className="text-sm text-muted">
            {deckName} · today · {episode.lines.length} lines · {episode.speakers.A} and {episode.speakers.B}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3.5">
          <button
            type="button"
            onClick={togglePlayAll}
            className="rounded-lg border border-accent bg-accent px-3.5 py-[7px] font-semibold text-on-accent"
          >
            {loading ? "Loading…" : playing >= 0 ? "Stop" : "Play all"}
          </button>
          <div className="flex flex-wrap gap-3.5 text-sm">
            {toggles.map(({ key, label }) => (
              <label key={key} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={help[key]}
                  onChange={(e) => setHelp({ ...help, [key]: e.target.checked })}
                />
                {label}
              </label>
            ))}
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={slow}
                onChange={(e) => {
                  slowRef.current = e.target.checked;
                  setSlow(e.target.checked);
                }}
              />
              Slower
            </label>
          </div>
        </div>
      </div>

      {error && (
        <p role="alert" className="mx-[18px] mt-3 text-sm text-bad">
          {error}
        </p>
      )}

      <ol className="py-1.5">
        {episode.lines.map((line, i) => (
          <li
            key={i}
            className={`grid grid-cols-[72px_auto_minmax(0,1fr)] items-start gap-3 border-l-[3px] px-[18px] py-3 ${
              playing === i ? "border-accent bg-accent-soft" : "border-transparent"
            }`}
          >
            <span className="pt-1.5 text-xs text-muted">{episode.speakers[line.speaker]}</span>
            <PlayButton
              text={line.hanzi}
              label={`line ${i + 1}`}
              voice={SPEAKER_VOICES[line.speaker]}
              rate={slow ? SLOW_RATE : 1}
            />
            <div>
              {help.pinyin && <Pinyin text={line.pinyin} className="text-lg" />}
              {help.hanzi && (
                <p lang="zh" className="font-zh text-muted">
                  {line.hanzi}
                </p>
              )}
              {help.english && <p className="text-sm text-muted">{line.english}</p>}
              {!help.pinyin && !help.hanzi && !help.english && <p className="pt-1 text-sm text-muted">Audio only</p>}
              {line.wordIds.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {line.wordIds.map((id) => {
                    const word = words.get(id);
                    return word ? <WordChip key={id} word={word} /> : null;
                  })}
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>

      {episode.quiz.length > 0 && <Quiz quiz={episode.quiz} />}

      <div className="flex flex-col gap-3 border-t border-line p-[18px]">
        <h3 className="text-[17px]">Words in this episode</h3>
        <div className="flex flex-wrap gap-1.5">
          {episode.words.map((w) => (
            <WordChip key={w.id} word={w} showEnglish missing={w.kind !== "extra" && !usedIds.has(w.id)} />
          ))}
        </div>
        {episode.deckId !== null && <MakeEpisodeButton deckId={episode.deckId} label="Write a new episode" />}
      </div>
    </section>
  );
}

function Quiz({ quiz }: { quiz: Episode["quiz"] }) {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  return (
    <div className="flex flex-col gap-4 border-t border-line p-[18px]">
      <h3 className="text-[17px]">Check your listening</h3>
      {quiz.map((q, qi) => {
        const answer = answers[qi];
        return (
          <div key={qi}>
            <p className="mb-2 font-medium">
              {qi + 1}. {q.question}
            </p>
            <div className="flex flex-wrap gap-2">
              {q.options.map((option, oi) => {
                const style =
                  answer === undefined
                    ? "border-line hover:border-accent"
                    : oi === q.answerIndex
                      ? "border-ok font-semibold text-ok"
                      : oi === answer
                        ? "border-bad text-bad"
                        : "border-line text-muted";
                return (
                  <button
                    key={oi}
                    type="button"
                    disabled={answer !== undefined}
                    onClick={() => setAnswers({ ...answers, [qi]: oi })}
                    className={`rounded-lg border bg-surface px-3 py-[5px] ${style}`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const KIND_STYLES: Record<FocusWord["kind"], string> = {
  due: "border-warn text-warn",
  new: "border-accent text-accent",
  studied: "border-line text-muted",
  extra: "border-dashed border-warn text-warn", // due, but from another deck
};

/** A focus word as a small pill: pinyin (you may not read the characters yet), why it's here. */
export function WordChip({ word, showEnglish = false, missing = false }: { word: FocusWord; showEnglish?: boolean; missing?: boolean }) {
  return (
    <span
      title={missing ? "The model didn't use this word in the dialogue" : `${word.hanzi} · ${word.english}`}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-[9px] py-px text-xs ${KIND_STYLES[word.kind]} ${
        missing ? "line-through opacity-60" : ""
      }`}
    >
      {word.pinyin}
      {showEnglish && <span className="text-muted">· {word.english}</span>}
      <span>· {word.kind === "extra" ? "due, other deck" : word.kind}</span>
    </span>
  );
}
