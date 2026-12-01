import type { CedictLine } from "./types";

/**
 * Parser for the CC-CEDICT text file. Pure functions, no I/O: the import
 * script (scripts/import-cedict.ts) reads the file and writes the database.
 *
 * Line format:  Traditional Simplified [pin1 yin1] /definition 1/definition 2/
 * Example:      漢字 汉字 [han4 zi4] /Chinese character/CL:個|个/
 * Lines starting with # are comments (licence, version).
 */

const LINE = /^(\S+) (\S+) \[([^\]]*)\] \/(.*)\/\s*$/;

/** Parse one line. Returns null for comments, blank lines and malformed lines. */
export function parseCedictLine(line: string): CedictLine | null {
  const match = LINE.exec(line);
  if (!match) return null;
  const [, traditional, simplified, pinyin, definitionText] = match;
  const definitions = definitionText.split("/").filter((d) => d.trim() !== "");
  if (definitions.length === 0) return null;
  return { simplified, traditional, pinyin: pinyin.trim(), definitions };
}

export type ParseResult = {
  entries: CedictLine[];
  skipped: string[]; // non-comment lines that didn't match the format (reported by the import script)
  merged: number; // lines that repeated an earlier (simplified, traditional, pinyin) key
};

/**
 * Parse the whole file. Lines with the same natural key (the table's unique
 * constraint) are merged into one entry: a batch upsert can't touch the same
 * row twice, so duplicates must be resolved before they reach the database.
 */
export function parseCedict(text: string): ParseResult {
  const byKey = new Map<string, CedictLine>();
  const skipped: string[] = [];
  let merged = 0;

  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === "" || line.startsWith("#")) continue;

    const entry = parseCedictLine(line);
    if (!entry) {
      skipped.push(line);
      continue;
    }

    const key = `${entry.simplified}\t${entry.traditional}\t${entry.pinyin}`;
    const existing = byKey.get(key);
    if (existing) {
      merged++;
      const newDefinitions = entry.definitions.filter((d) => !existing.definitions.includes(d));
      existing.definitions.push(...newDefinitions);
    } else {
      byKey.set(key, entry);
    }
  }

  return { entries: [...byKey.values()], skipped, merged };
}
