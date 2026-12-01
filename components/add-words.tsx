"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { generateAction, saveAction } from "@/app/add/actions";
import { Pinyin } from "@/components/pinyin";
import { PlayButton } from "@/components/play-button";
import type { GenerateResult } from "@/lib/words/generate";
import { LEVELS, WORD_COUNTS, type Level, type Suggestion } from "@/lib/words/schema";
import type { SaveResult } from "@/lib/words/store";

const EXAMPLE_TOPICS = ["Ordering bubble tea", "Things in my kitchen", "straw, sweet, less ice, to go"];

const panel = "rounded-[14px] border border-line bg-surface";
const field = "rounded-lg border border-line bg-bg px-2.5 py-2 text-ink";
const primaryButton =
  "rounded-lg border border-accent bg-accent px-3.5 py-[7px] font-semibold text-on-accent disabled:cursor-not-allowed disabled:opacity-50";

/** The Add Words page: topic form → checked suggestions → save picked words to a deck. */
export function AddWords() {
  const [topic, setTopic] = useState("Ordering bubble tea");
  const [level, setLevel] = useState<Level>("hsk1-2");
  const [count, setCount] = useState<(typeof WORD_COUNTS)[number]>(6);

  const [result, setResult] = useState<GenerateResult | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [deckName, setDeckName] = useState("");
  const [saved, setSaved] = useState<SaveResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [generating, startGenerating] = useTransition();
  const [saving, startSaving] = useTransition();

  function generate(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaved(null);
    startGenerating(async () => {
      const response = await generateAction({ topic, level, count });
      if (!response.ok) {
        setResult(null);
        setError(response.error);
        return;
      }
      const suggestions = response.data.suggestions;
      setResult(response.data);
      setSelected(new Set(suggestions.flatMap((s, i) => (isPickable(s) ? [i] : []))));
      setDeckName(topic.trim().slice(0, 80));
    });
  }

  function save() {
    if (!result) return;
    setError(null);
    const words = result.suggestions.filter((_, i) => selected.has(i));
    startSaving(async () => {
      const response = await saveAction({ deckName, topic, words });
      if (response.ok) setSaved(response.data);
      else setError(response.error);
    });
  }

  function toggle(index: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  const suggestions = result?.suggestions ?? [];
  const passed = suggestions.filter((s) => s.status !== "dropped").length;

  return (
    <>
      <form onSubmit={generate} className={panel}>
        <div className="grid grid-cols-1 items-end gap-2.5 p-[18px] md:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
          <label className="flex flex-col gap-1 text-[13px] text-muted">
            Topic or English words
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. things in my kitchen"
              className={field}
            />
          </label>
          <label className="flex flex-col gap-1 text-[13px] text-muted">
            Level
            <select value={level} onChange={(e) => setLevel(e.target.value as Level)} className={field}>
              {Object.entries(LEVELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[13px] text-muted">
            Words
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value) as (typeof WORD_COUNTS)[number])}
              className={field}
            >
              {WORD_COUNTS.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={generating || topic.trim() === ""} className={primaryButton}>
            {generating ? "Generating…" : "Generate"}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 px-[18px] pb-4">
          <span className="text-[13px] text-muted">Try:</span>
          {EXAMPLE_TOPICS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTopic(t)}
              className="rounded-full border border-dashed border-line px-3 py-[3px] text-[13px] text-muted hover:border-accent hover:text-accent"
            >
              {t}
            </button>
          ))}
        </div>
      </form>

      {error && (
        <p role="alert" className="mt-3.5 rounded-lg border border-bad px-3.5 py-2.5 text-sm text-bad">
          {error}
        </p>
      )}

      {generating && <Steps />}

      {!generating && !result && !error && (
        <p className="mt-3.5 max-w-[70ch] text-sm text-muted">
          Pick a suggestion or type your own topic, then press Generate. Nothing is saved until you add the words to a deck.
        </p>
      )}

      {!generating && result && (
        <>
          <div className={`${panel} mt-4 flex flex-col`}>
            {suggestions.map((s, i) => (
              <SuggestionRow
                key={`${s.hanzi}-${i}`}
                suggestion={s}
                checked={selected.has(i)}
                disabled={!isPickable(s) || saved !== null}
                onToggle={() => toggle(i)}
              />
            ))}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-line px-[18px] py-3.5">
              <span className="text-sm text-muted">
                {passed} of {suggestions.length} suggestions passed the dictionary check.
              </span>
              {saved ? (
                <Chip tone="ok">
                  Added {saved.added} word{saved.added === 1 ? "" : "s"} to “{saved.deckName}”
                  {saved.skipped > 0 && ` (${saved.skipped} already saved)`}
                </Chip>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <label className="sr-only" htmlFor="deck-name">
                    Deck name
                  </label>
                  <input
                    id="deck-name"
                    value={deckName}
                    onChange={(e) => setDeckName(e.target.value)}
                    placeholder="Deck name"
                    className={`${field} w-56`}
                  />
                  <button
                    type="button"
                    onClick={save}
                    disabled={saving || selected.size === 0 || deckName.trim() === ""}
                    className={primaryButton}
                  >
                    {saving ? "Adding…" : `Add ${selected.size} word${selected.size === 1 ? "" : "s"}`}
                  </button>
                </div>
              )}
            </div>
          </div>
          <details className="mt-3.5">
            <summary className="cursor-pointer py-1 text-sm text-muted">See the model&apos;s raw structured output</summary>
            <pre className={`${panel} mt-2 overflow-x-auto p-3.5 font-mono text-[12.5px] leading-normal`}>
              {JSON.stringify(result.raw, null, 2)}
            </pre>
          </details>
        </>
      )}
    </>
  );
}

function isPickable(s: Suggestion): boolean {
  return s.status !== "dropped" && !s.alreadySaved;
}

/** Shown while the server action runs. One request does both steps, so the second can't tick separately. */
function Steps() {
  const steps = ["Ask gpt-6-luna for words as JSON matching a schema", "Check every word and example sentence against CC-CEDICT"];
  return (
    <ol className={`${panel} mt-4 flex flex-col gap-2.5 px-[18px] py-4`} aria-live="polite">
      {steps.map((step, i) => (
        <li key={step} className="flex items-center gap-2.5 text-muted">
          <span
            className={`size-[18px] flex-none rounded-full border-2 ${
              i === 0 ? "animate-spin border-accent border-t-transparent motion-reduce:animate-none" : "border-line"
            }`}
            aria-hidden="true"
          />
          {step}
        </li>
      ))}
    </ol>
  );
}

function SuggestionRow({
  suggestion: s,
  checked,
  disabled,
  onToggle,
}: {
  suggestion: Suggestion;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const dropped = s.status === "dropped";
  return (
    <div className={`border-t border-line px-[18px] py-3 first:border-t-0 ${dropped ? "opacity-60" : ""}`}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3.5 gap-y-1 md:grid-cols-[auto_16rem_minmax(0,1fr)_auto]">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={onToggle}
          aria-label={`Add ${s.english}`}
          className="size-4 accent-[var(--accent)]"
        />
        <div className="flex items-center gap-2.5">
          {dropped ? <span className="size-8 flex-none" /> : <PlayButton text={s.hanzi} label={s.english} />}
          <div className={dropped ? "line-through" : ""}>
            <Pinyin text={s.pinyin} className="text-xl" />
            <div lang="zh" className="font-zh text-sm text-muted">
              {s.hanzi}
            </div>
          </div>
        </div>
        <div className={`col-start-2 md:col-start-auto ${dropped ? "line-through" : ""}`}>
          <div>{s.english}</div>
          {s.definitions.length > 0 && (
            <div className="text-[13px] text-muted" title="CC-CEDICT definitions">
              Dictionary: {s.definitions.join("; ")}
            </div>
          )}
        </div>
        <div className="col-start-2 flex flex-wrap gap-1.5 md:col-start-auto md:justify-end">
          <StatusChip suggestion={s} />
          {s.alreadySaved && <Chip>Already saved</Chip>}
        </div>
      </div>
      {s.status === "corrected" && (
        <p className="mt-1 pl-[72px] text-xs text-muted">
          The model said <Pinyin text={s.modelPinyin} />; CC-CEDICT reads it as shown.
        </p>
      )}
      {!dropped && s.example.hanzi && <Example example={s.example} />}
    </div>
  );
}

function Example({ example }: { example: Suggestion["example"] }) {
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 pl-[72px] text-[13px]">
      <PlayButton text={example.hanzi} label={example.english} size="sm" />
      <Pinyin text={example.pinyin} />
      <span lang="zh" className="font-zh text-muted">
        {example.hanzi}
      </span>
      <span className="text-muted">{example.english}</span>
      {example.check === "corrected" && <Chip tone="warn">Sentence pinyin corrected</Chip>}
      {example.check === "unchecked" && <Chip>Sentence pinyin not checked</Chip>}
    </div>
  );
}

function StatusChip({ suggestion }: { suggestion: Suggestion }) {
  switch (suggestion.status) {
    case "verified":
      return <Chip tone="ok">✓ In CC-CEDICT</Chip>;
    case "corrected":
      return <Chip tone="warn">Pinyin corrected</Chip>;
    case "phrase":
      return <Chip tone="accent">Phrase · parts in CC-CEDICT</Chip>;
    case "dropped":
      return <Chip tone="bad">Not found · dropped</Chip>;
  }
}

function Chip({ tone, children }: { tone?: "ok" | "warn" | "bad" | "accent"; children: ReactNode }) {
  const color = { ok: "text-ok border-current", warn: "text-warn border-current", bad: "text-bad border-current", accent: "text-accent border-current" };
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-[9px] py-px text-xs ${
        tone ? color[tone] : "border-line text-muted"
      }`}
    >
      {children}
    </span>
  );
}
