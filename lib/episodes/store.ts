import "server-only";
import { getSupabase } from "@/lib/supabase/server";
import type { Level } from "@/lib/words/schema";
import { Episode } from "./schema";
import type { Deck, WordWithCards } from "./select";

/** Database access for episodes. Thin: queries only; the rules live in select.ts and build.ts. */

const COLUMNS = "day, deckId:deck_id, title, speakers, words, lines, quiz"; // deckId: PostgREST renames the column

/** A deck's episode for a day (one per deck per day). */
export async function getEpisode(day: string, deckId: number): Promise<Episode | null> {
  const { data, error } = await getSupabase()
    .from("episodes")
    .select(COLUMNS)
    .eq("day", day)
    .eq("deck_id", deckId)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load the episode: ${error.message}`);
  return data ? Episode.parse(data) : null;
}

/** The title of a deck's most recent episode, so a new one can pick another scene. */
export async function getLastEpisodeTitle(deckId: number): Promise<string | null> {
  const { data, error } = await getSupabase()
    .from("episodes")
    .select("title")
    .eq("deck_id", deckId)
    .order("day", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load the last episode: ${error.message}`);
  return data?.title ?? null;
}

/** Save a deck's episode for the day, replacing an earlier one for the same deck and day. */
export async function saveEpisode(episode: Episode): Promise<void> {
  const { deckId, ...rest } = episode;
  const { error } = await getSupabase()
    .from("episodes")
    .upsert({ ...rest, deck_id: deckId }, { onConflict: "day,deck_id" });
  if (error) throw new Error(`Couldn't save the episode: ${error.message}`);
}

/** Every word with its deck and two cards (a few hundred rows for one person, so no paging). */
export async function getWordsWithCards(): Promise<WordWithCards[]> {
  const { data, error } = await getSupabase()
    .from("words")
    .select("id, deck_id, hanzi, pinyin, english, cards(direction, state, due, last_review)")
    .order("id");
  if (error) throw new Error(`Couldn't load your words: ${error.message}`);
  return data as WordWithCards[];
}

export async function getDecks(): Promise<Deck[]> {
  const { data, error } = await getSupabase().from("decks").select("id, name").order("name");
  if (error) throw new Error(`Couldn't load your decks: ${error.message}`);
  return data;
}

export async function getLevel(): Promise<Level> {
  const { data, error } = await getSupabase().from("settings").select("level").eq("id", 1).single();
  if (error) throw new Error(`Couldn't load settings: ${error.message}`);
  return data.level as Level;
}
