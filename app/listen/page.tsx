import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EpisodePlayer, WordChip } from "@/components/episode-player";
import { MakeEpisodeButton } from "@/components/make-episode-button";
import { ViewHeader } from "@/components/view-header";
import { getListeningChoices } from "@/lib/episodes/generate";
import type { Episode, FocusWord } from "@/lib/episodes/schema";
import { defaultDeck, endOfLocalDay, pickEpisodeWords, type DeckChoice } from "@/lib/episodes/select";
import { getEpisode } from "@/lib/episodes/store";
import { localDay } from "@/lib/usage";

export const metadata: Metadata = { title: "Listening" };

export default function ListeningPage(props: PageProps<"/listen">) {
  return (
    <>
      <ViewHeader
        title="Listening"
        description="A short dialogue set in one of your decks, built around the words you're due to review. Listen first, then turn on help if you need it."
      />
      <Suspense fallback={<p className="text-muted">Loading today&apos;s episode…</p>}>
        <TodaysEpisode searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

/** Reads ?deck= (or picks the default deck), then today's episode for it (Cache Components: connection() + Suspense). */
async function TodaysEpisode({ searchParams }: { searchParams: PageProps<"/listen">["searchParams"] }) {
  await connection(); // the default deck depends on what's due now
  const { deck: deckParam } = await searchParams;

  let decks: DeckChoice[];
  let episode: Episode | null = null;
  let selected: DeckChoice | null;
  let words: FocusWord[] = [];
  try {
    const choices = await getListeningChoices();
    decks = choices.decks;
    selected = decks.find((d) => String(d.id) === deckParam) ?? defaultDeck(decks);
    if (selected) {
      episode = await getEpisode(localDay(), selected.id);
      if (!episode) words = pickEpisodeWords(selected.id, choices.words, endOfLocalDay(new Date()));
    }
  } catch (error) {
    return (
      <p role="alert" className="rounded-lg border border-bad px-3.5 py-2.5 text-sm text-bad">
        {error instanceof Error ? error.message : String(error)}
      </p>
    );
  }

  if (!selected) {
    return (
      <section className="rounded-[14px] border border-line bg-surface p-[18px]">
        <p className="mb-3">Episodes are built from your decks, and you don&apos;t have any words yet.</p>
        <Link href="/add" className="text-accent underline underline-offset-2">
          Add some words
        </Link>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <DeckPicker decks={decks} selectedId={selected.id} />
      {episode ? (
        <EpisodePlayer key={selected.id} episode={episode} deckName={selected.name} />
      ) : (
        <NoEpisodeYet deck={selected} words={words} />
      )}
    </div>
  );
}

/** One link per deck (?deck=id), with how many of its words are due. */
function DeckPicker({ decks, selectedId }: { decks: DeckChoice[]; selectedId: number }) {
  return (
    <nav aria-label="Decks" className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted">Deck:</span>
      {decks.map((deck) => {
        const selected = deck.id === selectedId;
        return (
          <Link
            key={deck.id}
            href={`/listen?deck=${deck.id}`}
            aria-current={selected ? "page" : undefined}
            className={`rounded-full border px-3 py-1 ${
              selected ? "border-accent bg-accent-soft text-accent" : "border-line hover:border-accent hover:text-accent"
            }`}
          >
            {deck.name}
            <span className="ml-1.5 text-xs text-muted">
              {deck.due > 0 ? `${deck.due} due` : deck.fresh === deck.words ? "new" : "nothing due"}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

function NoEpisodeYet({ deck, words }: { deck: DeckChoice; words: FocusWord[] }) {
  return (
    <section className="flex flex-col gap-4 rounded-[14px] border border-line bg-surface p-[18px]">
      <div>
        <h2 className="mb-2 text-lg">Words for today&apos;s {deck.name} episode</h2>
        <div className="flex flex-wrap gap-1.5">
          {words.map((w) => (
            <WordChip key={w.id} word={w} showEnglish />
          ))}
        </div>
      </div>
      <MakeEpisodeButton deckId={deck.id} label="Make today's episode" primary />
      <p className="text-sm text-muted">
        Takes about 20 seconds.
        {words.some((w) => w.kind === "extra") &&
          " Words marked “due, other deck” are used only if they fit the scene."}
      </p>
    </section>
  );
}
