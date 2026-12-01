import type { NextRequest } from "next/server";
import { DialogueNotSupportedError, getDialogueAudio } from "@/lib/audio/service";
import { dialogueTurns } from "@/lib/episodes/build";
import { getEpisode } from "@/lib/episodes/store";
import { UsageLimitError } from "@/lib/usage";

/**
 * GET /api/episode-audio?deck=3&day=2026-12-01 → the whole episode dialogue as one wav (D24)
 * A route handler for the same reason as /api/audio: the browser fetches it like a file.
 * The server looks the episode up itself, so the browser can't ask for arbitrary text.
 * 404 when there's no such episode or the voice provider can't do dialogues (the player
 * then falls back to playing the lines one by one).
 */
export async function GET(request: NextRequest) {
  const deckId = Number(request.nextUrl.searchParams.get("deck"));
  const day = request.nextUrl.searchParams.get("day") ?? "";
  if (!Number.isInteger(deckId) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    return Response.json({ error: "Pass ?deck= and ?day=YYYY-MM-DD." }, { status: 400 });
  }

  try {
    const episode = await getEpisode(day, deckId);
    if (!episode) return Response.json({ error: "No episode for that deck and day." }, { status: 404 });
    const { bytes, mime } = await getDialogueAudio(dialogueTurns(episode.lines));
    return new Response(Buffer.from(bytes), {
      headers: { "Content-Type": mime, "Cache-Control": "private, max-age=604800" },
    });
  } catch (error) {
    if (error instanceof DialogueNotSupportedError) return Response.json({ error: error.message }, { status: 404 });
    if (error instanceof UsageLimitError) return Response.json({ error: error.message }, { status: 429 });
    console.error(`Episode audio for deck ${deckId} on ${day} failed:`, error);
    return Response.json({ error: error instanceof Error ? error.message : "Audio failed." }, { status: 502 });
  }
}
