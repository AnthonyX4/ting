import "server-only";
import { getSupabase } from "@/lib/supabase/server";
import { gradeCard as schedule, previewIntervals, type CardRow, type GradeValue } from "./scheduler";
import {
  deckCounts,
  eligibleNewCards,
  LEARN_AHEAD_MINUTES,
  newCardsLeftToday,
  startOfLocalDay,
  type CardBrief,
  type DeckCard,
} from "./select";

/**
 * The review queue: which card to show next, and saving a grade.
 * Order: cards due now (oldest first) → new cards (daily limit) → learning
 * cards due within LEARN_AHEAD_MINUTES → done.
 * With a deck (Decks page, D25), only that deck's cards count; the daily
 * new-card limit is shared by all decks.
 */

const CARD_COLUMNS =
  "id, word_id, direction, due, stability, difficulty, scheduled_days, learning_steps, reps, lapses, state, last_review";

export type ReviewCard = {
  id: number;
  direction: "listen" | "speak";
  state: number;
  intervals: Record<GradeValue, string>;
  word: {
    id: number;
    hanzi: string;
    pinyin: string;
    english: string;
    exampleHanzi: string | null;
    examplePinyin: string | null;
    exampleEnglish: string | null;
    source: string;
    deck: string;
    definitions: string[];
  };
};

export type Queue = {
  card: ReviewCard | null;
  due: number; // reviewed cards due now (including the one shown)
  newLeft: number; // new cards still allowed today
  nextDue: string | null; // when the next card comes due, if nothing is due now
};

type CardWithWord = CardRow & {
  word_id: number;
  direction: "listen" | "speak";
  words: {
    hanzi: string;
    pinyin: string;
    english: string;
    example_hanzi: string | null;
    example_pinyin: string | null;
    example_english: string | null;
    source: string;
    cedict_id: number | null;
    decks: { name: string } | null;
  };
};

/** The ids of a deck's words, or null for "all decks" (no filter). */
async function deckWordIds(deckId: number | null): Promise<number[] | null> {
  if (deckId === null) return null;
  const { data, error } = await getSupabase().from("words").select("id").eq("deck_id", deckId);
  if (error) throw new Error(`Review queue failed: ${error.message}`);
  return data.map((w) => w.id);
}

/** How many more new cards today allows (one limit shared by all decks). */
async function newLeftToday(now: Date): Promise<number> {
  const { count, error } = await getSupabase()
    .from("review_logs")
    .select("*", { count: "exact", head: true })
    .eq("state", 0)
    .gte("reviewed_at", startOfLocalDay(now).toISOString());
  if (error) throw new Error(`Review queue failed: ${error.message}`);
  return newCardsLeftToday(count ?? 0);
}

/** New cards that may be shown now (in order), and how many more new cards today allows. */
async function newCardsNow(now: Date, wordIds: number[] | null): Promise<{ eligible: CardBrief[]; newLeft: number }> {
  // New cards + listen cards, to apply the "recognise before producing" rule. Small for one learner.
  let briefs = getSupabase().from("cards").select("id, word_id, direction, state").or("state.eq.0,direction.eq.listen");
  if (wordIds) briefs = briefs.in("word_id", wordIds);
  const [newLeft, cards] = await Promise.all([newLeftToday(now), briefs]);
  if (cards.error) throw new Error(`Review queue failed: ${cards.error.message}`);
  return { eligible: newLeft > 0 ? eligibleNewCards(cards.data as CardBrief[]) : [], newLeft };
}

export async function getQueue(now = new Date(), deckId: number | null = null): Promise<Queue> {
  const supabase = getSupabase();
  const nowIso = now.toISOString();
  const wordIds = await deckWordIds(deckId);

  let dueCount = supabase.from("cards").select("*", { count: "exact", head: true }).gt("state", 0).lte("due", nowIso);
  if (wordIds) dueCount = dueCount.in("word_id", wordIds);
  const [due, { eligible: eligibleNew, newLeft }] = await Promise.all([dueCount, newCardsNow(now, wordIds)]);
  if (due.error) throw new Error(`Review queue failed: ${due.error.message}`);

  // 1. the most overdue card that is already being learned or reviewed
  let dueNow = supabase.from("cards").select("id").gt("state", 0).lte("due", nowIso);
  if (wordIds) dueNow = dueNow.in("word_id", wordIds);
  const overdue = await dueNow.order("due").limit(1);
  if (overdue.error) throw new Error(`Review queue failed: ${overdue.error.message}`);
  // 2. otherwise a new card
  let pickId: number | null = overdue.data[0]?.id ?? eligibleNew[0]?.id ?? null;
  // 3. otherwise a learning card due soon (better than waiting 10 minutes)
  if (pickId === null) {
    const aheadIso = new Date(now.getTime() + LEARN_AHEAD_MINUTES * 60_000).toISOString();
    let soon = supabase.from("cards").select("id").in("state", [1, 3]).lte("due", aheadIso);
    if (wordIds) soon = soon.in("word_id", wordIds);
    const learning = await soon.order("due").limit(1);
    if (learning.error) throw new Error(`Review queue failed: ${learning.error.message}`);
    pickId = learning.data[0]?.id ?? null;
  }

  const counts = { due: due.count ?? 0, newLeft: Math.min(newLeft, eligibleNew.length) };
  if (pickId === null) {
    return { card: null, ...counts, nextDue: await nextDueTime(nowIso, wordIds) };
  }
  return { card: await loadCard(pickId, now), ...counts, nextDue: null };
}

export type PreviewWord = {
  id: number;
  hanzi: string;
  pinyin: string;
  english: string;
  exampleHanzi: string | null;
  examplePinyin: string | null;
  exampleEnglish: string | null;
};

export type SessionPreview = {
  due: number; // cards due now (counts only: the review still tests them)
  newWords: PreviewWord[]; // words you'll meet for the first time, with their answers
  newSpeakCards: number; // "English → say it" cards starting today, for words you already know by ear
};

/**
 * What a review session holds, shown before it starts (D25): how many cards are due,
 * and the new words in the order they'll come, so you can hear them first.
 */
export async function getSessionPreview(now = new Date(), deckId: number | null = null): Promise<SessionPreview> {
  const supabase = getSupabase();
  const wordIds = await deckWordIds(deckId);
  let dueCount = supabase.from("cards").select("*", { count: "exact", head: true }).gt("state", 0).lte("due", now.toISOString());
  if (wordIds) dueCount = dueCount.in("word_id", wordIds);
  const [due, { eligible, newLeft }] = await Promise.all([dueCount, newCardsNow(now, wordIds)]);
  if (due.error) throw new Error(`Review preview failed: ${due.error.message}`);

  const today = eligible.slice(0, newLeft);
  const listenWordIds = today.filter((c) => c.direction === "listen").map((c) => c.word_id);
  let newWords: PreviewWord[] = [];
  if (listenWordIds.length > 0) {
    const { data, error } = await supabase
      .from("words")
      .select("id, hanzi, pinyin, english, exampleHanzi:example_hanzi, examplePinyin:example_pinyin, exampleEnglish:example_english")
      .in("id", listenWordIds);
    if (error) throw new Error(`Review preview failed: ${error.message}`);
    const byId = new Map(data.map((w) => [w.id, w as PreviewWord]));
    newWords = listenWordIds.flatMap((id) => byId.get(id) ?? []); // keep the order they'll come in
  }
  return { due: due.count ?? 0, newWords, newSpeakCards: today.length - listenWordIds.length };
}

/** A deck's id and name, or null if there's no such deck. */
export async function findDeck(deckId: number): Promise<{ id: number; name: string } | null> {
  const { data, error } = await getSupabase().from("decks").select("id, name").eq("id", deckId).maybeSingle();
  if (error) throw new Error(`Couldn't load the deck: ${error.message}`);
  return data;
}

/** Every word in a deck, shaped like a review card's word, for practice (D26). */
export async function getPracticeWords(deckId: number): Promise<ReviewCard["word"][]> {
  const { data, error } = await getSupabase()
    .from("words")
    .select(
      "id, hanzi, pinyin, english, example_hanzi, example_pinyin, example_english, source, decks(name), cedict_entries(definitions)",
    )
    .eq("deck_id", deckId)
    .order("id");
  if (error) throw new Error(`Couldn't load the deck's words: ${error.message}`);
  type Row = {
    id: number;
    hanzi: string;
    pinyin: string;
    english: string;
    example_hanzi: string | null;
    example_pinyin: string | null;
    example_english: string | null;
    source: string;
    decks: { name: string } | null;
    cedict_entries: { definitions: string[] } | null;
  };
  return (data as unknown as Row[]).map((w) => ({
    id: w.id,
    hanzi: w.hanzi,
    pinyin: w.pinyin,
    english: w.english,
    exampleHanzi: w.example_hanzi,
    examplePinyin: w.example_pinyin,
    exampleEnglish: w.example_english,
    source: w.source,
    deck: w.decks?.name ?? "",
    definitions: w.cedict_entries?.definitions.slice(0, 4) ?? [],
  }));
}

export type DeckOverview = { id: number; name: string; words: number; due: number; new: number };

/** Every deck with its due and new cards, for the Decks page (D25). */
export async function getDeckOverview(now = new Date()): Promise<{ decks: DeckOverview[]; newLeft: number }> {
  const [decks, newLeft] = await Promise.all([
    getSupabase().from("decks").select("id, name, words(id, cards(id, word_id, direction, state, due))").order("name"),
    newLeftToday(now),
  ]);
  if (decks.error) throw new Error(`Couldn't load your decks: ${decks.error.message}`);
  type Row = { id: number; name: string; words: { id: number; cards: DeckCard[] }[] };
  return {
    newLeft,
    decks: (decks.data as Row[]).map((deck) => ({
      id: deck.id,
      name: deck.name,
      words: deck.words.length,
      ...deckCounts(
        deck.words.flatMap((w) => w.cards),
        now,
        newLeft,
      ),
    })),
  };
}

/** Grade a card and save the review. Returns false if it was already graded (e.g. a double key press). */
export async function gradeCard(cardId: number, grade: GradeValue, now = new Date()): Promise<boolean> {
  const supabase = getSupabase();
  const { data: row, error } = await supabase.from("cards").select(CARD_COLUMNS).eq("id", cardId).single();
  if (error) throw new Error(`Card ${cardId} not found: ${error.message}`);

  const { update, log } = schedule(row as CardRow, grade, now);

  // Only update if nobody graded it in between: reps still matches what we read.
  const updated = await supabase.from("cards").update(update).eq("id", cardId).eq("reps", row.reps).select("id");
  if (updated.error) throw new Error(`Saving the grade failed: ${updated.error.message}`);
  if (updated.data.length === 0) return false;

  const logged = await supabase.from("review_logs").insert(log);
  if (logged.error) throw new Error(`Saving the review log failed: ${logged.error.message}`);
  return true;
}

async function nextDueTime(nowIso: string, wordIds: number[] | null): Promise<string | null> {
  let request = getSupabase().from("cards").select("due").gt("state", 0).gt("due", nowIso);
  if (wordIds) request = request.in("word_id", wordIds);
  const { data, error } = await request.order("due").limit(1);
  if (error) throw new Error(`Review queue failed: ${error.message}`);
  return data[0]?.due ?? null;
}

async function loadCard(cardId: number, now: Date): Promise<ReviewCard> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("cards")
    .select(
      `${CARD_COLUMNS}, words(hanzi, pinyin, english, example_hanzi, example_pinyin, example_english, source, cedict_id, decks(name))`,
    )
    .eq("id", cardId)
    .single();
  if (error) throw new Error(`Loading card ${cardId} failed: ${error.message}`);
  const card = data as unknown as CardWithWord;
  const word = card.words;

  let definitions: string[] = [];
  if (word.cedict_id !== null) {
    const entry = await supabase.from("cedict_entries").select("definitions").eq("id", word.cedict_id).maybeSingle();
    definitions = (entry.data?.definitions as string[] | undefined)?.slice(0, 4) ?? [];
  }

  return {
    id: card.id,
    direction: card.direction,
    state: card.state,
    intervals: previewIntervals(card, now),
    word: {
      id: card.word_id,
      hanzi: word.hanzi,
      pinyin: word.pinyin,
      english: word.english,
      exampleHanzi: word.example_hanzi,
      examplePinyin: word.example_pinyin,
      exampleEnglish: word.example_english,
      source: word.source,
      deck: word.decks?.name ?? "",
      definitions,
    },
  };
}
