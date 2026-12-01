import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Practice } from "@/components/practice";
import { ViewHeader } from "@/components/view-header";
import { shuffle } from "@/lib/review/practice";
import { findDeck, getPracticeWords, type ReviewCard } from "@/lib/review/queue";

export const metadata: Metadata = { title: "Practice" };

export default function PracticePage({ searchParams }: PageProps<"/practice">) {
  return (
    <Suspense fallback={<ViewHeader title="Practice" description="Loading the deck…" />}>
      <PracticeSession searchParams={searchParams} />
    </Suspense>
  );
}

/** Reads ?deck= and the deck's words per request (Cache Components: connection() + the Suspense above). */
async function PracticeSession({ searchParams }: { searchParams: PageProps<"/practice">["searchParams"] }) {
  await connection();
  const { deck: deckParam } = await searchParams;
  const deckId = typeof deckParam === "string" && /^\d+$/.test(deckParam) ? Number(deckParam) : null;

  let deck: { id: number; name: string } | null = null;
  let words: ReviewCard["word"][] = [];
  try {
    deck = deckId === null ? null : await findDeck(deckId);
    if (deck) words = await getPracticeWords(deck.id);
  } catch (error) {
    return (
      <>
        <ViewHeader title="Practice" description="Couldn't load the deck." />
        <p role="alert" className="rounded-lg border border-bad px-3.5 py-2.5 text-sm text-bad">
          {error instanceof Error ? error.message : String(error)}
        </p>
      </>
    );
  }

  if (!deck || words.length === 0) {
    return (
      <>
        <ViewHeader title="Practice" description={deck ? `${deck.name} has no words yet.` : "Pick a deck to practice."} />
        <Link href="/decks" className="text-accent underline underline-offset-2">
          Go to Decks
        </Link>
      </>
    );
  }
  // A new order each visit (shuffled here, so the server and browser agree on it).
  return <Practice key={deck.id} deck={deck} words={shuffle(words)} />;
}
