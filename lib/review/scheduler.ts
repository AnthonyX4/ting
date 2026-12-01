import { dateDiffInDays, fsrs, Rating, State, type Card, type Grade, type ReviewLog } from "ts-fsrs";
import { formatInterval } from "./format";

/**
 * Spaced repetition with FSRS (ts-fsrs). Pure: converts between our `cards`
 * rows and ts-fsrs Cards, and computes the next state for a grade.
 * The cards table mirrors ts-fsrs's Card type (step 2 migration), so this is mostly renaming.
 */

// Default FSRS parameters: aim for 90% recall, (re)learning steps 1m → 10m.
// Fuzz is off so the interval shown on a grade button is the one you get.
const scheduler = fsrs({ enable_fuzz: false });

export type GradeValue = 1 | 2 | 3 | 4;

/** A row of the cards table, as Supabase returns it (timestamps are ISO strings). */
export type CardRow = {
  id: number;
  due: string;
  stability: number;
  difficulty: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number; // 0 New, 1 Learning, 2 Review, 3 Relearning
  last_review: string | null;
};

export function toFsrsCard(row: CardRow, now: Date): Card {
  const lastReview = row.last_review ? new Date(row.last_review) : undefined;
  return {
    due: new Date(row.due),
    stability: row.stability,
    difficulty: row.difficulty,
    elapsed_days: lastReview ? Math.max(0, dateDiffInDays(lastReview, now)) : 0, // deprecated in ts-fsrs; computed, not stored
    scheduled_days: row.scheduled_days,
    learning_steps: row.learning_steps,
    reps: row.reps,
    lapses: row.lapses,
    state: row.state as State,
    last_review: lastReview,
  };
}

/** The columns to update on the card after a review. */
export function toCardUpdate(card: Card) {
  return {
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review?.toISOString() ?? null,
  };
}

/** The review_logs row for a review (state/due/stability are the card's values BEFORE it). */
export function toLogRow(cardId: number, log: ReviewLog) {
  return {
    card_id: cardId,
    rating: log.rating,
    state: log.state,
    due: log.due.toISOString(),
    stability: log.stability,
    difficulty: log.difficulty,
    scheduled_days: log.scheduled_days,
    learning_steps: log.learning_steps,
    reviewed_at: log.review.toISOString(),
  };
}

export function gradeCard(row: CardRow, grade: GradeValue, now: Date) {
  const { card, log } = scheduler.next(toFsrsCard(row, now), now, grade as Grade);
  return { update: toCardUpdate(card), log: toLogRow(row.id, log) };
}

/** What each grade button would schedule, e.g. { 1: "1m", 2: "6m", 3: "10m", 4: "8d" }. */
export function previewIntervals(row: CardRow, now: Date): Record<GradeValue, string> {
  const preview = scheduler.repeat(toFsrsCard(row, now), now);
  return {
    1: formatInterval(now, preview[Rating.Again].card.due),
    2: formatInterval(now, preview[Rating.Hard].card.due),
    3: formatInterval(now, preview[Rating.Good].card.due),
    4: formatInterval(now, preview[Rating.Easy].card.due),
  };
}
