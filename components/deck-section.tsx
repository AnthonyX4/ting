"use client";

import Link from "next/link";
import { useState, useTransition, type FormEvent } from "react";
import { deleteDeckAction, deleteWordAction, renameDeckAction, type ActionResult } from "@/app/bank/actions";
import { Pinyin } from "@/components/pinyin";
import { PlayButton } from "@/components/play-button";
import type { BankWord } from "@/lib/bank/words";
import { SOURCE_NAMES } from "@/lib/review/format";

/**
 * One deck in the word bank: a collapsible section with rename and delete,
 * and a table of its words (each can be deleted). Deletes ask for a second
 * click instead of a pop-up, and can't be undone.
 */

// Fixed column widths so every deck's table lines up with the others.
const COLUMNS = [
  { heading: "", width: "w-14" },
  { heading: "Pinyin", width: "w-[21%]" },
  { heading: "English", width: "" },
  { heading: "Characters", width: "w-[12%]" },
  { heading: "Source", width: "w-[18%]" },
  { heading: "Status", width: "w-[10%]" },
  { heading: "Next review", width: "w-[11%]" },
  { heading: "", width: "w-[88px]" },
];

const STATUS_PILL = {
  New: "bg-accent-soft text-accent",
  Learning: "border border-current text-warn",
  Review: "border border-current text-ok",
} as const;

const smallButton = "rounded-md px-2 py-0.5 text-[13px] text-muted hover:bg-accent-soft hover:text-accent disabled:opacity-50";
const dangerButton = "rounded-md border border-bad px-2 py-0.5 text-[13px] font-semibold text-bad hover:bg-bad hover:text-surface disabled:opacity-50";

type Props = {
  deck: { id: number; name: string } | null;
  words: BankWord[];
  totalWords: number; // all words in the deck, even when a search shows fewer
  showFilterLink: boolean;
};

export function DeckSection({ deck, words, totalWords, showFilterLink }: Props) {
  const [open, setOpen] = useState(true);
  const [mode, setMode] = useState<"view" | "rename" | "confirmDelete">("view");
  const [name, setName] = useState(deck?.name ?? "");
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, startAction] = useTransition();

  function act(action: () => Promise<ActionResult>, after?: () => void) {
    startAction(async () => {
      const result = await action();
      setMessage(result.ok ? { text: result.message, error: false } : { text: result.error, error: true });
      if (result.ok) after?.();
    });
  }

  function rename(event: FormEvent) {
    event.preventDefault();
    if (!deck) return;
    act(() => renameDeckAction({ deckId: deck.id, name }), () => setMode("view"));
  }

  const title = deck?.name ?? "No deck";
  const listId = `deck-${deck?.id ?? "none"}-words`;

  return (
    <section className="overflow-hidden rounded-[14px] border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-2.5 px-4 py-3">
        {mode === "rename" && deck ? (
          <form onSubmit={rename} className="flex flex-1 flex-wrap items-center gap-2">
            <label htmlFor={`rename-${deck.id}`} className="sr-only">
              Deck name
            </label>
            <input
              id={`rename-${deck.id}`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              maxLength={80}
              className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-2.5 py-1.5 text-ink"
            />
            <button type="submit" disabled={pending || !name.trim()} className={smallButton}>
              Save
            </button>
            <button type="button" onClick={() => {
                setMode("view");
                setName(deck.name);
              }} className={smallButton}>
              Cancel
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls={listId}
            className="flex min-w-0 items-center gap-2.5 text-left"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-4 flex-none text-muted transition-transform ${open ? "rotate-90" : ""}`}>
              <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <h2 className="text-base">{title}</h2>
            <span className="rounded-full border border-line bg-bg px-2 text-xs tabular-nums text-muted">
              {words.length === totalWords ? totalWords : `${words.length} of ${totalWords}`}
            </span>
          </button>
        )}

        {deck && mode === "view" && (
          <div className="ml-auto flex items-center gap-1">
            {showFilterLink && (
              <Link href={`/bank?deck=${deck.id}`} className={smallButton}>
                Only this deck
              </Link>
            )}
            <button type="button" onClick={() => setMode("rename")} className={smallButton}>
              Rename
            </button>
            <button type="button" onClick={() => setMode("confirmDelete")} className={smallButton}>
              Delete
            </button>
          </div>
        )}

        {deck && mode === "confirmDelete" && (
          <div role="alert" className="ml-auto flex flex-wrap items-center gap-2 text-[13px] text-bad">
            Delete “{deck.name}” and its {totalWords} word{totalWords === 1 ? "" : "s"}, with their cards and review history? This
            can&apos;t be undone.
            <button type="button" disabled={pending} onClick={() => act(() => deleteDeckAction(deck.id))} className={dangerButton}>
              {pending ? "Deleting…" : "Delete deck"}
            </button>
            <button type="button" onClick={() => setMode("view")} className={smallButton}>
              Cancel
            </button>
          </div>
        )}
      </div>

      {message && (
        <p role={message.error ? "alert" : "status"} className={`px-4 pb-2 text-[13px] ${message.error ? "text-bad" : "text-muted"}`}>
          {message.text}
        </p>
      )}

      {open && (
        <div id={listId} className="overflow-x-auto border-t border-line">
          {words.length === 0 ? (
            <p className="px-4 py-5 text-sm text-muted">No words in this deck.</p>
          ) : (
            <table className="w-full min-w-[820px] table-fixed border-collapse text-sm">
              <colgroup>
                {COLUMNS.map((column, i) => (
                  <col key={i} className={column.width} />
                ))}
              </colgroup>
              <thead>
                <tr className="text-left text-xs tracking-[.04em] text-muted uppercase">
                  {COLUMNS.map((column, i) => (
                    <th key={i} className="border-b border-line px-3 py-2.5 font-medium whitespace-nowrap">
                      {column.heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {words.map((word) => (
                  <WordRow key={word.id} word={word} onResult={setMessage} />
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}

function WordRow({ word, onResult }: { word: BankWord; onResult: (m: { text: string; error: boolean }) => void }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startDelete] = useTransition();
  const cell = "border-b border-line px-3 py-[9px] align-middle group-last/row:border-b-0";

  function remove() {
    startDelete(async () => {
      const result = await deleteWordAction(word.id);
      onResult(result.ok ? { text: `Deleted ${word.hanzi} (${word.english}).`, error: false } : { text: result.error, error: true });
      setConfirming(false);
    });
  }

  return (
    <tr className="group/row">
      <td className={cell}>
        <PlayButton text={word.hanzi} label={word.english} />
      </td>
      <td className={`${cell} text-[17px]`}>
        <Pinyin text={word.pinyin} />
      </td>
      <td className={cell}>{word.english}</td>
      <td lang="zh" className={`${cell} font-zh text-muted`}>
        {word.hanzi}
      </td>
      <td className={cell}>
        <span className="inline-flex rounded-full border border-line px-[9px] py-px text-xs whitespace-nowrap text-muted">
          {SOURCE_NAMES[word.source] ?? word.source}
        </span>
      </td>
      <td className={cell}>
        <span className={`rounded-full px-[9px] py-px text-xs whitespace-nowrap ${STATUS_PILL[word.status]}`}>{word.status}</span>
      </td>
      <td className={`${cell} whitespace-nowrap tabular-nums`}>{word.nextReview ?? "—"}</td>
      <td className={`${cell} text-right`}>
        {confirming ? (
          <button
            type="button"
            disabled={pending}
            onClick={remove}
            onBlur={() => !pending && setConfirming(false)}
            autoFocus
            className={dangerButton}
          >
            {pending ? "…" : "Delete?"}
          </button>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} aria-label={`Delete ${word.english}`} className={smallButton}>
            Delete
          </button>
        )}
      </td>
    </tr>
  );
}
