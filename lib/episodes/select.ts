import type { FocusWord } from "./schema";

/**
 * Which deck an episode is about, and which words it uses (SPEC D23).
 * Pure, so the rules are easy to test.
 *
 * Words for a deck's episode, up to MAX_DECK_WORDS:
 *   - the deck's due words (most overdue first), then its new words (in the order
 *     you added them), then its other studied words
 *   - plus up to MAX_EXTRA words due today from other decks, used only if they fit
 *
 * The default deck is the one that needs you most: most due words; if nothing is due,
 * the newest deck you haven't started; otherwise the newest deck.
 */

export const MAX_DECK_WORDS = 8;
export const MAX_EXTRA = 2;

export type WordWithCards = {
  id: number;
  deck_id: number;
  hanzi: string;
  pinyin: string;
  english: string;
  cards: { direction: "listen" | "speak"; state: number; due: string; last_review: string | null }[];
};

export type Deck = { id: number; name: string };

/** A deck in the Listening page's picker. */
export type DeckChoice = Deck & { words: number; due: number; fresh: number };

const STATE_NEW = 0;

function isStudied(word: WordWithCards): boolean {
  return word.cards.some((c) => c.state !== STATE_NEW);
}

/** When the word's first studied card is due (Infinity if not studied). */
function firstDue(word: WordWithCards): number {
  const studied = word.cards.filter((c) => c.state !== STATE_NEW);
  return Math.min(...studied.map((c) => new Date(c.due).getTime()));
}

function isDue(word: WordWithCards, endOfToday: Date): boolean {
  return firstDue(word) <= endOfToday.getTime();
}

function toFocus(word: WordWithCards, kind: FocusWord["kind"]): FocusWord {
  return { id: word.id, hanzi: word.hanzi, pinyin: word.pinyin, english: word.english, kind };
}

export function deckChoices(decks: readonly Deck[], words: readonly WordWithCards[], endOfToday: Date): DeckChoice[] {
  return decks
    .map((deck) => {
      const own = words.filter((w) => w.deck_id === deck.id);
      return {
        ...deck,
        words: own.length,
        due: own.filter((w) => isDue(w, endOfToday)).length,
        fresh: own.filter((w) => !isStudied(w)).length,
      };
    })
    .filter((deck) => deck.words > 0);
}

/** The deck to show when you haven't picked one (decks with a higher id are newer). */
export function defaultDeck(choices: readonly DeckChoice[]): DeckChoice | null {
  const newestFirst = [...choices].sort((a, b) => b.id - a.id);
  const mostDue = [...newestFirst].sort((a, b) => b.due - a.due)[0]; // stable sort: newest wins a tie
  if (mostDue && mostDue.due > 0) return mostDue;
  return newestFirst.find((d) => d.fresh === d.words) ?? newestFirst[0] ?? null;
}

export function pickEpisodeWords(deckId: number, words: readonly WordWithCards[], endOfToday: Date): FocusWord[] {
  const own = words.filter((w) => w.deck_id === deckId);
  const due = own.filter((w) => isDue(w, endOfToday)).sort((a, b) => firstDue(a) - firstDue(b));
  const fresh = own.filter((w) => !isStudied(w)).sort((a, b) => a.id - b.id);
  const studied = own.filter((w) => isStudied(w) && !isDue(w, endOfToday)).sort((a, b) => a.id - b.id);
  const extra = words
    .filter((w) => w.deck_id !== deckId && isDue(w, endOfToday))
    .sort((a, b) => firstDue(a) - firstDue(b))
    .slice(0, MAX_EXTRA);

  const deckWords = [
    ...due.map((w) => toFocus(w, "due")),
    ...fresh.map((w) => toFocus(w, "new")),
    ...studied.map((w) => toFocus(w, "studied")),
  ].slice(0, MAX_DECK_WORDS);
  return [...deckWords, ...extra.map((w) => toFocus(w, "extra"))];
}

/** Midnight at the end of today (local time). */
export function endOfLocalDay(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
}
