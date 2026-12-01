import "server-only";
import { getSupabase } from "@/lib/supabase/server";

export type DeckSummary = { id: number; name: string; wordCount: number };

export type StudySummary = {
  decks: DeckSummary[];
  due: number; // cards already studied that are due for review now
  new: number; // cards never studied yet
  known: number; // words whose two cards (hear it, say it) are both in the long-term "Review" state
};

// ts-fsrs card states, as stored in cards.state (see the migration).
const STATE_NEW = 0;
const STATE_REVIEW = 2;

/** Decks and card counts for the left nav. */
export async function getStudySummary(): Promise<StudySummary> {
  const supabase = getSupabase();
  const now = new Date().toISOString();

  // `head: true` asks only for the row count, not the rows themselves.
  const countCards = () => supabase.from("cards").select("*", { count: "exact", head: true });

  const [decks, due, fresh, known] = await Promise.all([
    supabase.from("decks").select("id, name, words(count)").order("name"),
    countCards().gt("state", STATE_NEW).lte("due", now),
    countCards().eq("state", STATE_NEW),
    supabase.from("cards").select("word_id").eq("state", STATE_REVIEW), // a few hundred rows at most
  ]);

  for (const result of [decks, due, fresh, known]) {
    if (result.error) throw new Error(result.error.message);
  }

  return {
    decks: (decks.data ?? []).map((deck) => ({
      id: deck.id,
      name: deck.name,
      wordCount: deck.words[0]?.count ?? 0,
    })),
    due: due.count ?? 0,
    new: fresh.count ?? 0,
    known: knownWords((known.data ?? []).map((card) => card.word_id)),
  };
}

/** Words that appear twice among the cards in Review: both directions graduated. */
export function knownWords(reviewCardWordIds: readonly number[]): number {
  const seen = new Set<number>();
  let known = 0;
  for (const id of reviewCardWordIds) {
    if (seen.has(id)) known++;
    else seen.add(id);
  }
  return known;
}
