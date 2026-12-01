import "server-only";
import { matchesProgress, type ProgressFilter } from "@/lib/review/progress";
import { getSupabase } from "@/lib/supabase/server";
import { nextReview, searchFilter, wordStatus, type CardSummary, type WordStatus } from "./search";

export type BankWord = {
  id: number;
  hanzi: string;
  pinyin: string;
  english: string;
  source: string;
  deck: { id: number; name: string } | null;
  status: WordStatus;
  nextReview: string | null;
};

export type DeckInfo = { id: number; name: string; wordCount: number };

export type BankResult = {
  words: BankWord[];
  total: number;
  deckName: string | null; // set when filtered to one deck
  decks: DeckInfo[]; // every deck with its full word count (for empty decks and delete confirmations)
};

const LIMIT = 500; // plenty for one learner; the search narrows it further

/**
 * Saved words, newest first, optionally searched, filtered to one deck, and filtered
 * by progress (due / new / known, the same rules as the counts in the left nav).
 */
export async function getBankWords(
  query: string,
  deckId: number | null,
  progress: ProgressFilter | null = null,
  now = new Date(),
): Promise<BankResult> {
  const supabase = getSupabase();
  let request = supabase
    .from("words")
    .select("id, hanzi, pinyin, english, source, decks(id, name), cards(direction, state, due)", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(LIMIT);

  const filter = searchFilter(query);
  if (filter) request = request.or(filter);
  if (deckId !== null) request = request.eq("deck_id", deckId);

  const [{ data, count, error }, decks] = await Promise.all([
    request,
    supabase.from("decks").select("id, name, words(count)").order("created_at", { ascending: false }),
  ]);
  if (error) throw new Error(`Couldn't load the word bank: ${error.message}`);
  if (decks.error) throw new Error(`Couldn't load decks: ${decks.error.message}`);
  const deckInfo: DeckInfo[] = decks.data.map((d) => ({
    id: d.id,
    name: d.name,
    wordCount: (d.words as { count: number }[])[0]?.count ?? 0,
  }));

  type Row = Omit<BankWord, "deck" | "status" | "nextReview"> & {
    decks: { id: number; name: string } | null;
    cards: CardSummary[];
  };
  const rows = (data as unknown as Row[]).filter((row) => !progress || matchesProgress(row.cards, progress, now));
  const words = rows.map((row) => ({
    id: row.id,
    hanzi: row.hanzi,
    pinyin: row.pinyin,
    english: row.english,
    source: row.source,
    deck: row.decks,
    status: wordStatus(row.cards),
    nextReview: nextReview(row.cards, now),
  }));

  return {
    words,
    total: progress ? words.length : (count ?? words.length), // the database count doesn't know the progress filter
    deckName: deckInfo.find((d) => d.id === deckId)?.name ?? null,
    decks: deckInfo,
  };
}
