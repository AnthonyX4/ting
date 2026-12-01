import "server-only";
import { matchesProgress, type ProgressCard, type ProgressFilter } from "@/lib/review/progress";
import { getSupabase } from "@/lib/supabase/server";

export type DeckSummary = { id: number; name: string; wordCount: number };

export type StudySummary = {
  decks: DeckSummary[];
  due: number; // words with a card due for review now
  new: number; // words not started yet (no card studied)
  known: number; // words whose two cards (hear it, say it) are both in the long-term "Review" state
};

type CardRow = ProgressCard & { word_id: number };

/** Decks and word counts for the left nav. */
export async function getStudySummary(): Promise<StudySummary> {
  const supabase = getSupabase();
  const [decks, cards] = await Promise.all([
    supabase.from("decks").select("id, name, words(count)").order("name"),
    supabase.from("cards").select("word_id, state, due"), // two per word: a few hundred rows at most
  ]);
  if (decks.error) throw new Error(decks.error.message);
  if (cards.error) throw new Error(cards.error.message);

  return {
    decks: (decks.data ?? []).map((deck) => ({
      id: deck.id,
      name: deck.name,
      wordCount: deck.words[0]?.count ?? 0,
    })),
    ...countWords(cards.data ?? [], new Date()),
  };
}

/** Due / New / Known in words (the rules are in lib/review/progress.ts). */
export function countWords(cards: readonly CardRow[], now: Date): Pick<StudySummary, ProgressFilter> {
  const byWord = [...Map.groupBy(cards, (card) => card.word_id).values()];
  const count = (filter: ProgressFilter) => byWord.filter((wordCards) => matchesProgress(wordCards, filter, now)).length;
  return { due: count("due"), new: count("new"), known: count("known") };
}
