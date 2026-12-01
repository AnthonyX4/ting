import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Reviewer } from "@/components/reviewer";
import { ViewHeader } from "@/components/view-header";
import { findDeck, getQueue, getSessionPreview, type Queue, type SessionPreview } from "@/lib/review/queue";

export const metadata: Metadata = { title: "Review" };

export default function ReviewPage({ searchParams }: PageProps<"/review">) {
  return (
    <Suspense fallback={<ViewHeader title="Review" description="Loading your cards…" />}>
      <ReviewSession searchParams={searchParams} />
    </Suspense>
  );
}

/**
 * Reads ?deck= (study one deck, from the Decks page) and the queue per request
 * (Cache Components: connection() + the Suspense above).
 */
async function ReviewSession({ searchParams }: { searchParams: PageProps<"/review">["searchParams"] }) {
  await connection();
  const { deck: deckParam } = await searchParams;
  const deckId = typeof deckParam === "string" && /^\d+$/.test(deckParam) ? Number(deckParam) : null;

  let queue: Queue;
  let preview: SessionPreview;
  let deck: { id: number; name: string } | null = null;
  try {
    if (deckId !== null) deck = await findDeck(deckId); // an unknown deck id falls back to all decks
    const now = new Date();
    [queue, preview] = await Promise.all([getQueue(now, deck?.id ?? null), getSessionPreview(now, deck?.id ?? null)]);
  } catch (error) {
    return (
      <>
        <ViewHeader title="Review" description="Couldn't load your cards." />
        <p role="alert" className="rounded-lg border border-bad px-3.5 py-2.5 text-sm text-bad">
          {error instanceof Error ? error.message : String(error)}
        </p>
      </>
    );
  }
  // key: switching decks starts a fresh session (preview first)
  return <Reviewer key={deck?.id ?? "all"} initial={queue} preview={preview} deck={deck} />;
}
