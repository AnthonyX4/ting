import type { FocusWord } from "./schema";

/**
 * Which words today's episode is built around. Pure, so the rules are easy to test.
 *
 * Rules:
 *   - words with a review card due by the end of today, most overdue first (up to MAX_DUE)
 *   - if fewer than MIN_STUDIED are due, top up with recently studied words
 *   - plus up to MAX_NEW words you haven't studied yet, in the order you added them
 */

export const MAX_DUE = 8;
export const MIN_STUDIED = 4;
export const MAX_NEW = 2;

export type WordWithCards = {
  id: number;
  hanzi: string;
  pinyin: string;
  english: string;
  cards: { direction: "listen" | "speak"; state: number; due: string; last_review: string | null }[];
};

const STATE_NEW = 0;

export function pickFocusWords(words: readonly WordWithCards[], endOfToday: Date): FocusWord[] {
  const studied = words.filter((w) => w.cards.some((c) => c.state !== STATE_NEW));

  const due = studied
    .map((w) => ({ word: w, firstDue: earliest(w.cards.filter((c) => c.state !== STATE_NEW).map((c) => c.due)) }))
    .filter(({ firstDue }) => firstDue <= endOfToday.getTime())
    .sort((a, b) => a.firstDue - b.firstDue)
    .slice(0, MAX_DUE)
    .map(({ word }) => word);

  const dueIds = new Set(due.map((w) => w.id));
  const recent = studied
    .filter((w) => !dueIds.has(w.id))
    .map((w) => ({ word: w, lastReview: latest(w.cards.map((c) => c.last_review)) }))
    .sort((a, b) => b.lastReview - a.lastReview)
    .slice(0, Math.max(0, MIN_STUDIED - due.length))
    .map(({ word }) => word);

  const fresh = words
    .filter((w) => w.cards.some((c) => c.direction === "listen" && c.state === STATE_NEW))
    .sort((a, b) => a.id - b.id)
    .slice(0, MAX_NEW);

  return [
    ...due.map((w) => toFocus(w, "due" as const)),
    ...recent.map((w) => toFocus(w, "recent" as const)),
    ...fresh.map((w) => toFocus(w, "new" as const)),
  ];
}

function toFocus(word: WordWithCards, kind: FocusWord["kind"]): FocusWord {
  return { id: word.id, hanzi: word.hanzi, pinyin: word.pinyin, english: word.english, kind };
}

function earliest(dates: readonly string[]): number {
  return Math.min(...dates.map((d) => new Date(d).getTime()));
}

function latest(dates: readonly (string | null)[]): number {
  return Math.max(0, ...dates.filter((d) => d !== null).map((d) => new Date(d).getTime()));
}

/** Midnight at the end of today (local time). */
export function endOfLocalDay(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
}
