import "server-only";
import { getSupabase } from "@/lib/supabase/server";

/**
 * Deleting and renaming. Deletes cascade in the database (step 2 migration):
 *   deck → its words → their cards → their review logs.
 * Cached audio is kept: it's stored by text, so it's reused if the word comes back.
 */

export async function deleteDeck(deckId: number): Promise<{ name: string; words: number }> {
  const supabase = getSupabase();
  const { data: deck, error } = await supabase.from("decks").select("name, words(count)").eq("id", deckId).maybeSingle();
  if (error) throw new Error(`Couldn't read the deck: ${error.message}`);
  if (!deck) throw new Error("That deck no longer exists.");

  const removed = await supabase.from("decks").delete().eq("id", deckId);
  if (removed.error) throw new Error(`Couldn't delete the deck: ${removed.error.message}`);
  return { name: deck.name, words: (deck.words as { count: number }[])[0]?.count ?? 0 };
}

export async function deleteWord(wordId: number): Promise<void> {
  const { error } = await getSupabase().from("words").delete().eq("id", wordId);
  if (error) throw new Error(`Couldn't delete the word: ${error.message}`);
}

export async function renameDeck(deckId: number, name: string): Promise<void> {
  const { error } = await getSupabase().from("decks").update({ name }).eq("id", deckId);
  if (error?.code === "23505") throw new Error(`A deck named “${name}” already exists.`); // unique_violation
  if (error) throw new Error(`Couldn't rename the deck: ${error.message}`);
}
