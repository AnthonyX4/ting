import "server-only";
import { getSupabase } from "@/lib/supabase/server";
import { MAX_KNOWN_WORDS, type KnownWord, type TutorContext, type TutorWord } from "./prompt";

/** What the tutor knows for one request: the current word (if any) and the words you've studied. */
export async function loadTutorContext(wordId: number | null): Promise<TutorContext> {
  const [word, knownWords] = await Promise.all([wordId === null ? null : loadWord(wordId), loadKnownWords()]);
  return { word, knownWords };
}

async function loadWord(wordId: number): Promise<TutorWord | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("words")
    .select("hanzi, pinyin, english, example_hanzi, example_english, cedict_id")
    .eq("id", wordId)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load the word: ${error.message}`);
  if (!data) return null;

  let definitions: string[] = [];
  if (data.cedict_id !== null) {
    const entry = await supabase.from("cedict_entries").select("definitions").eq("id", data.cedict_id).maybeSingle();
    definitions = (entry.data?.definitions as string[] | undefined)?.slice(0, 6) ?? [];
  }
  return {
    hanzi: data.hanzi,
    pinyin: data.pinyin,
    english: data.english,
    definitions,
    exampleHanzi: data.example_hanzi,
    exampleEnglish: data.example_english,
  };
}

/** Words whose listen card you've started studying, newest first. */
async function loadKnownWords(): Promise<KnownWord[]> {
  const { data, error } = await getSupabase()
    .from("words")
    .select("hanzi, pinyin, english, cards!inner(direction, state)")
    .eq("cards.direction", "listen")
    .gt("cards.state", 0)
    .order("created_at", { ascending: false })
    .limit(MAX_KNOWN_WORDS);
  if (error) throw new Error(`Couldn't load known words: ${error.message}`);
  return data.map((w) => ({ hanzi: w.hanzi, pinyin: w.pinyin, english: w.english }));
}
