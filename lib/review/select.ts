/**
 * Which new card to introduce next. Pure, so the rules are easy to test.
 *
 * Rules:
 *   - at most NEW_CARDS_PER_DAY new cards a day (counted from review_logs)
 *   - recognise before producing: a word's "speak" card (English → say it)
 *     only starts once its "listen" card (hear → meaning) has graduated to
 *     Review, so the two directions of one word never come back to back
 *   - otherwise in the order the words were added, listen cards first
 */

export const NEW_CARDS_PER_DAY = 20;
export const LEARN_AHEAD_MINUTES = 20; // show a learning card early rather than make you wait

export type CardBrief = { id: number; word_id: number; direction: "listen" | "speak"; state: number };

const STATE_NEW = 0;
const STATE_REVIEW = 2;

/** New cards that may be shown now, in order. */
export function eligibleNewCards(cards: readonly CardBrief[]): CardBrief[] {
  const graduatedListen = new Set(
    cards.filter((c) => c.direction === "listen" && c.state === STATE_REVIEW).map((c) => c.word_id),
  );
  return cards
    .filter((c) => c.state === STATE_NEW)
    .filter((c) => c.direction === "listen" || graduatedListen.has(c.word_id))
    .sort((a, b) => (a.direction === b.direction ? a.word_id - b.word_id : a.direction === "listen" ? -1 : 1));
}

export function newCardsLeftToday(introducedToday: number): number {
  return Math.max(0, NEW_CARDS_PER_DAY - introducedToday);
}

/** Midnight at the start of today, in the timezone of the machine running the app. */
export function startOfLocalDay(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export type DeckCard = CardBrief & { due: string };

/**
 * A deck's line on the Decks page, Anki-style, in cards (what a study session goes through):
 *   due  studied cards due now
 *   new  new cards you could start now (same rules as the queue), within today's shared limit
 */
export function deckCounts(cards: readonly DeckCard[], now: Date, newLeftToday: number): { due: number; new: number } {
  const due = cards.filter((c) => c.state !== STATE_NEW && new Date(c.due) <= now).length;
  return { due, new: Math.min(newLeftToday, eligibleNewCards(cards).length) };
}
