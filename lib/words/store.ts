import "server-only";
import { getSupabase } from "@/lib/supabase/server";
import type { SaveWordsInput, Suggestion } from "./schema";

/** Database reads and writes for saved words. */

const SOURCE: Record<Exclude<Suggestion["status"], "dropped">, string> = {
  verified: "ai_verified",
  corrected: "ai_corrected",
  phrase: "ai_phrase",
};

/** Every saved word's characters and pinyin (to skip duplicates). Fine for a personal word bank. */
export async function getSavedWords(): Promise<{ hanzi: string; pinyin: string }[]> {
  const { data, error } = await getSupabase().from("words").select("hanzi, pinyin").limit(2000);
  if (error) throw new Error(`Couldn't read saved words: ${error.message}`);
  return data;
}

export type SaveResult = { deckName: string; added: number; skipped: number };

/**
 * Save picked words into a deck (created if it doesn't exist yet).
 * Words already in the bank (same characters + pinyin) are skipped.
 * The words_create_cards trigger gives each new word its listen + speak cards.
 */
export async function saveWords(input: SaveWordsInput): Promise<SaveResult> {
  const words = input.words.filter((w) => w.status !== "dropped");
  if (words.length === 0) throw new Error("None of these words passed the dictionary check.");

  const supabase = getSupabase();
  const deckId = await findOrCreateDeck(input.deckName, input.topic);

  const rows = words.map((w) => ({
    deck_id: deckId,
    hanzi: w.hanzi,
    pinyin: w.pinyin,
    english: w.english,
    example_hanzi: w.example.hanzi || null,
    example_pinyin: w.example.pinyin || null,
    example_english: w.example.english || null,
    source: SOURCE[w.status as keyof typeof SOURCE],
    cedict_id: w.cedictId,
  }));

  // ignoreDuplicates = ON CONFLICT DO NOTHING; only the rows actually inserted come back.
  const { data, error } = await supabase
    .from("words")
    .upsert(rows, { onConflict: "hanzi,pinyin", ignoreDuplicates: true })
    .select("id");
  if (error) throw new Error(`Couldn't save words: ${error.message}`);

  return { deckName: input.deckName, added: data.length, skipped: rows.length - data.length };
}

async function findOrCreateDeck(name: string, topic: string): Promise<number> {
  const supabase = getSupabase();
  const existing = await supabase.from("decks").select("id").eq("name", name).maybeSingle();
  if (existing.error) throw new Error(`Couldn't read decks: ${existing.error.message}`);
  if (existing.data) return existing.data.id;

  const created = await supabase.from("decks").insert({ name, topic: topic || null }).select("id").single();
  if (created.error) throw new Error(`Couldn't create the deck: ${created.error.message}`);
  return created.data.id;
}
