"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { createEpisode, NoWordsError, warmEpisodeAudio } from "@/lib/episodes/generate";
import { UsageLimitError } from "@/lib/usage";

/**
 * Write today's episode, or replace it with a new one (3 a day, lib/usage).
 * Returns an error message, or null when done; the page then re-renders with the episode.
 */
export async function createEpisodeAction(): Promise<{ error: string } | null> {
  try {
    const episode = await createEpisode();
    revalidatePath("/listen");
    // After the response: make each line's audio so "Play all" doesn't wait. Failures are only logged.
    after(() => warmEpisodeAudio(episode));
    return null;
  } catch (error) {
    if (!(error instanceof NoWordsError || error instanceof UsageLimitError)) {
      console.error("Making the episode failed:", error);
    }
    return { error: error instanceof Error ? error.message : String(error) };
  }
}
