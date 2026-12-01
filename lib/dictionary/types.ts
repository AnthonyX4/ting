/** One CC-CEDICT line, parsed (not yet in the database, so no id). */
export type CedictLine = {
  simplified: string;
  traditional: string;
  pinyin: string; // exactly as CC-CEDICT writes it, e.g. "han4 zi4", "Bei3 jing1", "lu:4"
  definitions: string[];
};

/** A row of the cedict_entries table. */
export type CedictEntry = CedictLine & { id: number };

/**
 * The slice of the dictionary that grounding needs: simplified hanzi → all its
 * entries (one character can have several readings, e.g. 好 hao3 / hao4).
 * Built by lib/dictionary/lookup.ts from one database query, or by hand in tests.
 */
export type Dictionary = ReadonlyMap<string, CedictEntry[]>;
