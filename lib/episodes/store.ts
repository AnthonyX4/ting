import "server-only";
import { getSupabase } from "@/lib/supabase/server";
import type { Level } from "@/lib/words/schema";
import { Episode } from "./schema";
import type { WordWithCards } from "./select";

/** Database access for episodes. Thin: queries only; the rules live in select.ts and build.ts. */

export async function getEpisode(day: string): Promise<Episode | null> {
  const { data, error } = await getSupabase()
    .from("episodes")
    .select("day, title, speakers, words, lines, quiz")
    .eq("day", day)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load the episode: ${error.message}`);
  return data ? Episode.parse(data) : null;
}

/** Save today's episode, replacing an earlier one from the same day. */
export async function saveEpisode(episode: Episode): Promise<void> {
  const { error } = await getSupabase().from("episodes").upsert(episode, { onConflict: "day" });
  if (error) throw new Error(`Couldn't save the episode: ${error.message}`);
}

/** Every word with its two cards (a few hundred rows for one person, so no paging). */
export async function getWordsWithCards(): Promise<WordWithCards[]> {
  const { data, error } = await getSupabase()
    .from("words")
    .select("id, hanzi, pinyin, english, cards(direction, state, due, last_review)")
    .order("id");
  if (error) throw new Error(`Couldn't load your words: ${error.message}`);
  return data as WordWithCards[];
}

export async function getLevel(): Promise<Level> {
  const { data, error } = await getSupabase().from("settings").select("level").eq("id", 1).single();
  if (error) throw new Error(`Couldn't load settings: ${error.message}`);
  return data.level as Level;
}
