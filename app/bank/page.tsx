import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BankSearch } from "@/components/bank-search";
import { DeckSection } from "@/components/deck-section";
import { groupByDeck } from "@/lib/bank/search";
import { getBankWords, type BankResult } from "@/lib/bank/words";

export const metadata: Metadata = { title: "Word bank" };

export default function WordBankPage({ searchParams }: PageProps<"/bank">) {
  return (
    <>
      <header className="mb-[18px] flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl">Word bank</h1>
          <p className="mt-1 max-w-[62ch] text-muted">Every word you&apos;ve saved, with its audio and when FSRS will show it next.</p>
        </div>
        {/* useSearchParams needs a Suspense boundary under Cache Components */}
        <Suspense>
          <BankSearch />
        </Suspense>
      </header>
      <Suspense fallback={<p className="text-sm text-muted">Loading words…</p>}>
        <BankTable searchParams={searchParams} />
      </Suspense>
    </>
  );
}

/** Reads ?q= and ?deck= (request-time data, so it sits inside Suspense). */
async function BankTable({ searchParams }: { searchParams: PageProps<"/bank">["searchParams"] }) {
  // searchParams alone can be known ahead of time (prefetch); "next review in 3d" also needs the
  // current time, so mark this as per-request like the other pages (Cache Components).
  await connection();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q : "";
  const deckId = typeof params.deck === "string" && /^\d+$/.test(params.deck) ? Number(params.deck) : null;

  let result: BankResult;
  try {
    result = await getBankWords(query, deckId);
  } catch (error) {
    return (
      <p role="alert" className="rounded-lg border border-bad px-3.5 py-2.5 text-sm text-bad">
        {error instanceof Error ? error.message : String(error)}
      </p>
    );
  }

  // Without a search, also show decks that have no words (so they can still be renamed or deleted).
  const emptyDecksToShow = query ? [] : result.decks.filter((d) => deckId === null || d.id === deckId);
  const groups = groupByDeck(result.words, emptyDecksToShow);
  const totals = new Map(result.decks.map((d) => [d.id, d.wordCount]));

  return (
    <>
      {result.deckName && (
        <p className="mb-3 flex items-center gap-2 text-sm text-muted">
          Deck: <span className="text-ink">{result.deckName}</span>
          <Link href={query ? `/bank?q=${encodeURIComponent(query)}` : "/bank"} className="text-accent hover:underline">
            Show all decks
          </Link>
        </p>
      )}
      {groups.length === 0 && (
        <p className="rounded-[14px] border border-line bg-surface px-[18px] py-10 text-center text-muted">
          {query ? `No words match “${query}”.` : "No words yet. Add some from the Add words page."}
        </p>
      )}
      <div className="flex flex-col gap-3">
        {groups.map((group) => (
          <DeckSection
            key={group.deck?.id ?? "none"}
            deck={group.deck}
            words={group.words}
            totalWords={group.deck ? (totals.get(group.deck.id) ?? group.words.length) : group.words.length}
            showFilterLink={deckId === null}
          />
        ))}
      </div>
      <p className="mt-2.5 text-[13px] text-muted">
        {result.words.length === result.total
          ? `${result.total} word${result.total === 1 ? "" : "s"}`
          : `Showing ${result.words.length} of ${result.total} words`}
        {query && ` matching “${query}”`}
        {groups.length > 1 && ` in ${groups.length} decks`}
      </p>
    </>
  );
}
