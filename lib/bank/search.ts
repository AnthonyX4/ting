import { formatInterval } from "@/lib/review/format";

/**
 * Word bank search and display rules. Pure, so they're easy to test.
 *
 * One search box matches any of:
 *   English          "tea"          → english contains it
 *   characters       "茶"           → hanzi contains it
 *   pinyin, toned    "chá", "nǎi chá" → pinyin_compact (exact tones)
 *   pinyin, toneless "cha", "naicha", "lu"/"lv" → pinyin_plain
 * (pinyin_compact / pinyin_plain are generated columns; see migration add_word_search_columns.)
 */

const TONE_MARKS = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/;
const HAN = /[㐀-䶿一-鿿]/;

/** Mirrors the SQL translate() in the migration: marked vowel → plain letter, ü → v. */
function stripTones(text: string): string {
  return text
    .normalize("NFD")
    .replace(/ü/g, "v") // ü (u + diaeresis), with or without a tone mark
    .replace(/[̀-ͯ]/g, "") // drop the tone marks
    .normalize("NFC");
}

/**
 * The PostgREST `or` filter for a search, or null for an empty search.
 * Characters that have a meaning in PostgREST filters (, . ( ) " * % \) are
 * removed from the user's text first, so the query can't change the filter.
 */
export function searchFilter(query: string): string | null {
  const term = query
    .normalize("NFC")
    .toLowerCase()
    .replace(/[,.()"*%\\:]/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  if (!term) return null;

  const compact = term.replace(/[\s'’]/g, "");
  const conditions = [`english.ilike.*${term}*`];
  if (HAN.test(term)) conditions.push(`hanzi.like.*${compact}*`);
  if (TONE_MARKS.test(term)) {
    conditions.push(`pinyin_compact.like.*${compact}*`); // tones typed: match them exactly
  } else if (/^[a-zü\s'’]+$/.test(term)) {
    const plain = stripTones(compact);
    conditions.push(`pinyin_plain.like.*${plain}*`);
    if (plain.includes("u")) conditions.push(`pinyin_plain.like.*${plain.replace(/u/g, "v")}*`); // "lu" also finds lǜ
  }
  return conditions.join(",");
}

export type CardSummary = { direction: "listen" | "speak"; state: number; due: string };

export type WordStatus = "New" | "Learning" | "Review";

/** One status per word from its two cards: Learning if either is being (re)learned; New until the listen card is studied. */
export function wordStatus(cards: readonly CardSummary[]): WordStatus {
  if (cards.some((c) => c.state === 1 || c.state === 3)) return "Learning";
  const listen = cards.find((c) => c.direction === "listen");
  if (!listen || listen.state === 0) return "New";
  return "Review";
}

/** "Due now", "in 3d", or null for a word that hasn't been studied yet. */
export function nextReview(cards: readonly CardSummary[], now: Date): string | null {
  const studied = cards.filter((c) => c.state > 0).map((c) => new Date(c.due).getTime());
  if (studied.length === 0) return null;
  const next = Math.min(...studied);
  return next <= now.getTime() ? "Due now" : `in ${formatInterval(now, new Date(next))}`;
}

export type DeckGroup<W> = { deck: { id: number; name: string } | null; words: W[] };

/**
 * Group words by deck, keeping the incoming order (newest first): decks
 * appear in the order of their newest word, so the deck you just added is on top.
 * `alsoShow` decks without matching words are appended as empty groups
 * (used to show empty decks, so they can still be renamed or deleted).
 */
export function groupByDeck<W extends { deck: { id: number; name: string } | null }>(
  words: readonly W[],
  alsoShow: readonly { id: number; name: string }[] = [],
): DeckGroup<W>[] {
  const groups = new Map<number | null, DeckGroup<W>>();
  for (const word of words) {
    const key = word.deck?.id ?? null;
    let group = groups.get(key);
    if (!group) {
      group = { deck: word.deck, words: [] };
      groups.set(key, group);
    }
    group.words.push(word);
  }
  for (const deck of alsoShow) {
    if (!groups.has(deck.id)) groups.set(deck.id, { deck: { id: deck.id, name: deck.name }, words: [] });
  }
  return [...groups.values()];
}
