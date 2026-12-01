import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EpisodePlayer, WordChip } from "@/components/episode-player";
import { MakeEpisodeButton } from "@/components/make-episode-button";
import { ViewHeader } from "@/components/view-header";
import { getFocusWords } from "@/lib/episodes/generate";
import type { Episode, FocusWord } from "@/lib/episodes/schema";
import { getEpisode } from "@/lib/episodes/store";
import { localDay } from "@/lib/usage";

export const metadata: Metadata = { title: "Listening" };

export default function ListeningPage() {
  return (
    <>
      <ViewHeader
        title="Listening"
        description="A short dialogue written each day from the words you're due to review, plus a couple of new ones. Listen first, then turn on help if you need it."
      />
      <Suspense fallback={<p className="text-muted">Loading today&apos;s episode…</p>}>
        <TodaysEpisode />
      </Suspense>
    </>
  );
}

/** Today's episode if it exists, otherwise the words it would use (Cache Components: connection() + Suspense). */
async function TodaysEpisode() {
  await connection();
  let episode: Episode | null;
  let words: FocusWord[] = [];
  try {
    episode = await getEpisode(localDay());
    if (!episode) words = await getFocusWords();
  } catch (error) {
    return (
      <p role="alert" className="rounded-lg border border-bad px-3.5 py-2.5 text-sm text-bad">
        {error instanceof Error ? error.message : String(error)}
      </p>
    );
  }

  if (episode) return <EpisodePlayer episode={episode} />;
  return <NoEpisodeYet words={words} />;
}

function NoEpisodeYet({ words }: { words: FocusWord[] }) {
  if (words.length === 0) {
    return (
      <section className="rounded-[14px] border border-line bg-surface p-[18px]">
        <p className="mb-3">The episode is built from the words you&apos;re studying, and you don&apos;t have any yet.</p>
        <Link href="/add" className="text-accent underline underline-offset-2">
          Add some words
        </Link>
      </section>
    );
  }
  return (
    <section className="flex flex-col gap-4 rounded-[14px] border border-line bg-surface p-[18px]">
      <div>
        <h2 className="mb-2 text-lg">Today&apos;s words</h2>
        <div className="flex flex-wrap gap-1.5">
          {words.map((w) => (
            <WordChip key={w.id} word={w} showEnglish />
          ))}
        </div>
      </div>
      <MakeEpisodeButton label="Make today's episode" primary />
      <p className="text-sm text-muted">Takes about 20 seconds. Up to 3 episodes a day.</p>
    </section>
  );
}
