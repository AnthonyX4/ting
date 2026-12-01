import "server-only";
import { getSupabase } from "@/lib/supabase/server";
import { gradeCard as schedule, previewIntervals, type CardRow, type GradeValue } from "./scheduler";
import {
  eligibleNewCards,
  LEARN_AHEAD_MINUTES,
  newCardsLeftToday,
  startOfLocalDay,
  type CardBrief,
} from "./select";

/**
 * The review queue: which card to show next, and saving a grade.
 * Order: cards due now (oldest first) → new cards (daily limit) → learning
 * cards due within LEARN_AHEAD_MINUTES → done.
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

export async function getQueue(now = new Date()): Promise<Queue> {
  const supabase = getSupabase();
  const nowIso = now.toISOString();

  const [dueCount, introduced, briefs] = await Promise.all([
    supabase.from("cards").select("*", { count: "exact", head: true }).gt("state", 0).lte("due", nowIso),
    supabase
      .from("review_logs")
      .select("*", { count: "exact", head: true })
      .eq("state", 0)
      .gte("reviewed_at", startOfLocalDay(now).toISOString()),
    // New cards + listen cards, to apply the "recognise before producing" rule. Small for one learner.
    supabase.from("cards").select("id, word_id, direction, state").or("state.eq.0,direction.eq.listen"),
  ]);
  for (const r of [dueCount, introduced, briefs]) if (r.error) throw new Error(`Review queue failed: ${r.error.message}`);

  const newLeft = newCardsLeftToday(introduced.count ?? 0);
  const eligibleNew = newLeft > 0 ? eligibleNewCards(briefs.data as CardBrief[]) : [];

  // 1. the most overdue card that is already being learned or reviewed
  const dueNow = await supabase.from("cards").select("id").gt("state", 0).lte("due", nowIso).order("due").limit(1);
  if (dueNow.error) throw new Error(`Review queue failed: ${dueNow.error.message}`);
  // 2. otherwise a new card
  let pickId: number | null = dueNow.data[0]?.id ?? eligibleNew[0]?.id ?? null;
  // 3. otherwise a learning card due soon (better than waiting 10 minutes)
  if (pickId === null) {
    const aheadIso = new Date(now.getTime() + LEARN_AHEAD_MINUTES * 60_000).toISOString();
    const soon = await supabase.from("cards").select("id").in("state", [1, 3]).lte("due", aheadIso).order("due").limit(1);
    if (soon.error) throw new Error(`Review queue failed: ${soon.error.message}`);
    pickId = soon.data[0]?.id ?? null;
  }

  const counts = { due: dueCount.count ?? 0, newLeft: Math.min(newLeft, eligibleNew.length) };
  if (pickId === null) {
    return { card: null, ...counts, nextDue: await nextDueTime(nowIso) };
  }
  return { card: await loadCard(pickId, now), ...counts, nextDue: null };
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

async function nextDueTime(nowIso: string): Promise<string | null> {
  const { data, error } = await getSupabase()
    .from("cards")
    .select("due")
    .gt("state", 0)
    .gt("due", nowIso)
    .order("due")
    .limit(1);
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
