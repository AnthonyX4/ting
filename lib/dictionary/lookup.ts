import "server-only";
import { pinyin as libraryPinyin } from "pinyin-pro";
import { getSupabase } from "@/lib/supabase/server";
import { groundWord, lookupKeysFor, type Candidate, type GroundingResult } from "./grounding";
import { toToneMarks } from "./pinyin";
import { sentenceCandidate } from "./sentence";
import type { CedictEntry, Dictionary } from "./types";

/**
 * The database side of the dictionary service. Thin on purpose: fetch rows,
 * hand them to the pure functions in grounding.ts.
 */

// The lookup is a GET request with the keys in the URL. Example sentences add
// many keys, so they are sent in chunks to stay well under URL length limits.
const KEYS_PER_REQUEST = 100;

/** All entries for these simplified hanzi: one query per 100 keys, run in parallel. */
export async function lookupEntries(simplified: readonly string[]): Promise<Dictionary> {
  const keys = [...new Set(simplified.filter((key) => key !== ""))];
  const chunks: string[][] = [];
  for (let i = 0; i < keys.length; i += KEYS_PER_REQUEST) {
    chunks.push(keys.slice(i, i + KEYS_PER_REQUEST));
  }

  const supabase = getSupabase();
  const results = await Promise.all(
    chunks.map((chunk) =>
      supabase
        .from("cedict_entries")
        .select("id, simplified, traditional, pinyin, definitions")
        .in("simplified", chunk)
        .order("id"), // dictionary order, so ties in pickEntry() are deterministic
    ),
  );

  const dictionary = new Map<string, CedictEntry[]>();
  for (const { data, error } of results) {
    if (error) throw new Error(`Dictionary lookup failed: ${error.message}`);
    for (const row of data) {
      dictionary.set(row.simplified, [...(dictionary.get(row.simplified) ?? []), row]);
    }
  }
  return dictionary;
}

/**
 * Ground a batch of LLM candidates: fetch every piece any candidate might
 * need, then run the pure grounding per word.
 */
export async function groundWords(candidates: readonly Candidate[]): Promise<GroundingResult[]> {
  const keys = candidates.flatMap((c) => lookupKeysFor(c.hanzi));
  const dictionary = await lookupEntries(keys);
  return candidates.map((candidate) => groundWord(candidate, dictionary));
}

/**
 * Dictionary pinyin (tone marks) for whole sentences, one batch for all of them.
 * pinyin-pro only where the dictionary can't cover a sentence (e.g. a rare character).
 */
export async function sentencePinyin(texts: readonly string[]): Promise<string[]> {
  const candidates = texts.map(sentenceCandidate);
  const results = await groundWords(candidates);
  return results.map((result, i) =>
    "pinyin" in result && result.hanzi
      ? toToneMarks(result.pinyin)
      : libraryPinyin(candidates[i].hanzi, { toneSandhi: false }),
  );
}
