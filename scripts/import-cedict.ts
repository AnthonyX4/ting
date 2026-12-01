/**
 * Load CC-CEDICT into the cedict_entries table. Run on your machine:
 *
 *   npm run db:import-cedict
 *
 * Extract → transform → load:
 *   1. Extract: download the gzipped file from MDBG once, keep it in data/cedict/ (git-ignored).
 *   2. Transform: parse every line (lib/dictionary/parse-cedict.ts).
 *   3. Load: upsert in batches on the natural key (simplified, traditional, pinyin).
 *
 * Safe to re-run, e.g. with a newer CC-CEDICT: existing rows are updated in
 * place and keep their ids, so words.cedict_id links stay valid.
 * Delete data/cedict/ first to download a fresh copy.
 *
 * The npm script runs this with Node's `--conditions=react-server`, which makes
 * `import "server-only"` a no-op, so we reuse the app's one Supabase client.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { parseCedict } from "@/lib/dictionary/parse-cedict";
import { getSupabase } from "@/lib/supabase/server";

const DOWNLOAD_URL = "https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz";
const LOCAL_FILE = "data/cedict/cedict_ts.u8";
const BATCH_SIZE = 1000; // rows per request: about 125 KB of JSON

async function readDictionaryFile(): Promise<string> {
  if (existsSync(LOCAL_FILE)) {
    console.log(`Using ${LOCAL_FILE}`);
  } else {
    console.log(`Downloading ${DOWNLOAD_URL} …`);
    const response = await fetch(DOWNLOAD_URL);
    if (!response.ok) throw new Error(`Download failed: HTTP ${response.status}`);
    const text = gunzipSync(Buffer.from(await response.arrayBuffer()));
    mkdirSync("data/cedict", { recursive: true });
    writeFileSync(LOCAL_FILE, text);
    console.log(`Saved ${LOCAL_FILE}`);
  }
  return readFileSync(LOCAL_FILE, "utf8");
}

async function main() {
  // 1. Extract
  const text = await readDictionaryFile();

  // 2. Transform
  const { entries, skipped, merged } = parseCedict(text);
  console.log(`Parsed ${entries.length} entries (${merged} duplicate lines merged, ${skipped.length} malformed lines skipped)`);
  for (const line of skipped.slice(0, 5)) console.log(`  skipped: ${line}`);

  // 3. Load
  const supabase = getSupabase();
  for (let start = 0; start < entries.length; start += BATCH_SIZE) {
    const batch = entries.slice(start, start + BATCH_SIZE);
    const { error } = await supabase
      .from("cedict_entries")
      .upsert(batch, { onConflict: "simplified,traditional,pinyin" });
    if (error) throw new Error(`Upsert failed at row ${start}: ${error.message}`);
    process.stdout.write(`\rUpserted ${Math.min(start + BATCH_SIZE, entries.length)} / ${entries.length}`);
  }

  const { count, error } = await supabase.from("cedict_entries").select("*", { count: "exact", head: true });
  if (error) throw new Error(error.message);
  console.log(`\nDone. cedict_entries now has ${count} rows.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
