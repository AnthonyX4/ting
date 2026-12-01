import "server-only";
import { getSupabase } from "@/lib/supabase/server";
import { mimeType } from "./keys";

/**
 * Where cached audio lives: an index row in audio_assets + an mp3 or wav file in
 * the private Storage bucket "audio" (migrations create_audio_cache, allow_wav_audio).
 */

const BUCKET = "audio";

export type AudioSource = "tts" | "native";
export type AudioAsset = { hash: string; source: AudioSource; storage_path: string };

/** The first of these keys that already has audio, in the order given. */
export async function findAsset(hashes: readonly string[]): Promise<AudioAsset | null> {
  const { data, error } = await getSupabase()
    .from("audio_assets")
    .select("hash, source, storage_path")
    .in("hash", [...hashes]);
  if (error) throw new Error(`Audio lookup failed: ${error.message}`);
  for (const hash of hashes) {
    const row = data.find((r) => r.hash === hash);
    if (row) return row as AudioAsset;
  }
  return null;
}

export async function readAsset(asset: AudioAsset): Promise<Uint8Array> {
  const { data, error } = await getSupabase().storage.from(BUCKET).download(asset.storage_path);
  if (error) throw new Error(`Couldn't read cached audio: ${error.message}`);
  return new Uint8Array(await data.arrayBuffer());
}

/** Upload the file, then record it. Safe if two requests race: both write the same bytes. */
export async function saveAsset(
  hash: string,
  text: string,
  source: AudioSource,
  bytes: Uint8Array,
  format: "mp3" | "wav",
): Promise<void> {
  const supabase = getSupabase();
  const storagePath = `${source}/${hash}.${format}`;

  const upload = await supabase.storage
    .from(BUCKET)
    .upload(storagePath, bytes, { contentType: mimeType(storagePath), upsert: true });
  if (upload.error) throw new Error(`Couldn't store audio: ${upload.error.message}`);

  const insert = await supabase
    .from("audio_assets")
    .upsert({ hash, text, source, storage_path: storagePath, bytes: bytes.byteLength }, { onConflict: "hash", ignoreDuplicates: true });
  if (insert.error) throw new Error(`Couldn't record audio: ${insert.error.message}`);
}
