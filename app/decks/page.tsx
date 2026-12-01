import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ViewHeader } from "@/components/view-header";
import { getDeckOverview, type DeckOverview } from "@/lib/review/queue";

export const metadata: Metadata = { title: "Decks" };

export default function DecksPage() {
  return (
    <>
      <ViewHeader
        title="Decks"
        description="Study a deck's due and new cards (grades count toward your schedule, as in Review), or practice every word any time (doesn't count)."
      />
      <Suspense fallback={<p className="text-muted">Loading decks…</p>}>
        <DeckTable />
      </Suspense>
    </>
  );
}

/** Counts per request (Cache Components: connection() + the Suspense above). */
async function DeckTable() {
  await connection();
  let decks: DeckOverview[];
  let newLeft: number;
  try {
    ({ decks, newLeft } = await getDeckOverview());
  } catch (error) {
    return (
      <p role="alert" className="rounded-lg border border-bad px-3.5 py-2.5 text-sm text-bad">
        {error instanceof Error ? error.message : String(error)}
      </p>
    );
  }

  if (decks.length === 0) {
    return (
      <section className="rounded-[14px] border border-line bg-surface p-[18px]">
        <p className="mb-3">No decks yet: every set of words you add becomes a deck.</p>
        <Link href="/add" className="text-accent underline underline-offset-2">
          Add words
        </Link>
      </section>
    );
  }

  const total = { due: sum(decks, "due"), new: Math.min(newLeft, sum(decks, "new")), words: sum(decks, "words") };
  return (
    <section className="overflow-hidden rounded-[14px] border border-line bg-surface">
      <table className="w-full text-left">
        <thead className="text-xs uppercase tracking-[.08em] text-muted">
          <tr className="border-b border-line">
            <th className="px-[18px] py-3 font-medium">Deck</th>
            <th className="px-3 py-3 text-right font-medium">Due</th>
            <th className="px-3 py-3 text-right font-medium">New</th>
            <th className="px-3 py-3 text-right font-medium">Words</th>
            <th className="px-[18px] py-3">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {decks.map((deck) => (
            <DeckRow key={deck.id} name={deck.name} counts={deck} studyHref={`/review?deck=${deck.id}`} deckId={deck.id} />
          ))}
          <DeckRow name="All decks" counts={total} studyHref="/review" deckId={null} />
        </tbody>
      </table>
      <p className="border-t border-line px-[18px] py-3 text-[13px] text-muted">
        Due and New count cards (each word has a hear card and a say card). New cards left today: {newLeft}, shared by all
        decks.
      </p>
    </section>
  );
}

function DeckRow({
  name,
  counts,
  studyHref,
  deckId,
}: {
  name: string;
  counts: { due: number; new: number; words: number };
  studyHref: string;
  deckId: number | null;
}) {
  const nothingToStudy = counts.due === 0 && counts.new === 0;
  return (
    <tr className={deckId === null ? "bg-bg/40" : undefined}>
      <td className="px-[18px] py-3 font-medium">{name}</td>
      <td className={`px-3 py-3 text-right tabular-nums ${counts.due > 0 ? "text-warn" : "text-muted"}`}>{counts.due}</td>
      <td className={`px-3 py-3 text-right tabular-nums ${counts.new > 0 ? "text-accent" : "text-muted"}`}>{counts.new}</td>
      <td className="px-3 py-3 text-right tabular-nums text-muted">{counts.words}</td>
      <td className="px-[18px] py-3">
        <div className="flex items-center justify-end gap-3 text-sm">
          {deckId !== null && (
            <>
              <Link href={`/listen?deck=${deckId}`} className="text-muted hover:text-accent">
                Listen
              </Link>
              <Link href={`/bank?deck=${deckId}`} className="text-muted hover:text-accent">
                Words
              </Link>
              <Link
                href={`/practice?deck=${deckId}`}
                title="Every word, any time; doesn't change the schedule"
                className="rounded-lg border border-line px-3.5 py-[5px] hover:border-accent hover:text-accent"
              >
                Practice
              </Link>
            </>
          )}
          <Link
            href={studyHref}
            className={`rounded-lg border px-3.5 py-[5px] font-semibold ${
              nothingToStudy ? "border-line text-muted hover:border-accent" : "border-accent bg-accent text-on-accent"
            }`}
          >
            Study
          </Link>
        </div>
      </td>
    </tr>
  );
}

function sum(decks: readonly DeckOverview[], key: "due" | "new" | "words"): number {
  return decks.reduce((total, deck) => total + deck[key], 0);
}
