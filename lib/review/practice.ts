/**
 * Practice a deck (D26): every word, any time, without touching the review schedule.
 * Hear → meaning cards with two answers: Again (it comes back later in this round)
 * or Got it (done). The round ends when every word is done. Nothing is saved.
 * Pure, so the rules are easy to test.
 */

export const AGAIN_GAP = 3; // a missed word comes back after this many other words (or at the end)

export type PracticeState = {
  queue: number[]; // word ids still to get right, the first one is on screen
  done: number[]; // word ids answered "Got it", in order
  retried: number[]; // word ids that needed at least one "Again"
};

/** Fisher–Yates shuffle (returns a copy). */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function startPractice(wordIds: readonly number[]): PracticeState {
  return { queue: [...wordIds], done: [], retried: [] };
}

export function answerPractice(state: PracticeState, gotIt: boolean): PracticeState {
  const [current, ...rest] = state.queue;
  if (current === undefined) return state;
  if (gotIt) return { ...state, queue: rest, done: [...state.done, current] };
  const queue = [...rest.slice(0, AGAIN_GAP), current, ...rest.slice(AGAIN_GAP)];
  const retried = state.retried.includes(current) ? state.retried : [...state.retried, current];
  return { ...state, queue, retried };
}
