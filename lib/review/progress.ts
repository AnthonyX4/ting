/**
 * Due / New / Known, counted in words (each word has a hear card and a say card).
 * One definition, used by the sidebar counts (lib/study-summary.ts) and the word
 * bank filter (?status=), so a number and the list it links to always agree. Pure.
 *   due    at least one studied card is due by `now`
 *   new    no card studied yet
 *   known  both cards in long-term Review
 */

export const PROGRESS_FILTERS = ["due", "new", "known"] as const;
export type ProgressFilter = (typeof PROGRESS_FILTERS)[number];

export const PROGRESS_LABELS: Record<ProgressFilter, string> = {
  due: "Due for review",
  new: "Not started",
  known: "Known (heard and said)",
};

// ts-fsrs card states, as stored in cards.state (see the migration).
const STATE_NEW = 0;
const STATE_REVIEW = 2;

export type ProgressCard = { state: number; due: string };

export function isProgressFilter(value: unknown): value is ProgressFilter {
  return typeof value === "string" && (PROGRESS_FILTERS as readonly string[]).includes(value);
}

/** Does a word (given its cards) count as due / new / known? */
export function matchesProgress(cards: readonly ProgressCard[], filter: ProgressFilter, now: Date): boolean {
  const studied = cards.filter((c) => c.state !== STATE_NEW);
  switch (filter) {
    case "due":
      return studied.some((c) => new Date(c.due) <= now);
    case "new":
      return studied.length === 0;
    case "known":
      return cards.length === 2 && cards.every((c) => c.state === STATE_REVIEW);
  }
}
