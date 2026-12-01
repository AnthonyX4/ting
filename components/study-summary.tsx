import Link from "next/link";
import { connection } from "next/server";
import type { ProgressFilter } from "@/lib/review/progress";
import { getStudySummary, type StudySummary } from "@/lib/study-summary";

/**
 * Decks and Due/New/Known word counts, read from the database on every request.
 * The layout wraps this in <Suspense>, so the rest of the page renders
 * immediately and this part streams in when the query finishes.
 */
export async function StudySummaryPanel() {
  await connection(); // "this needs fresh data per request", so don't prerender it

  let summary: StudySummary;
  try {
    summary = await getStudySummary();
  } catch (error) {
    return <DatabaseError message={error instanceof Error ? error.message : String(error)} />;
  }

  return (
    <>
      <div>
        <div className="mb-1.5 px-2.5 text-[11px] uppercase tracking-[.08em] text-muted">Decks</div>
        {summary.decks.length === 0 ? (
          <p className="px-2.5 text-sm text-muted">No decks yet. Add words to create one.</p>
        ) : (
          summary.decks.map((deck) => (
            <Link
              key={deck.id}
              href={`/bank?deck=${deck.id}`}
              className="flex items-start justify-between gap-2 rounded-lg px-2.5 py-1 text-sm hover:bg-accent-soft hover:text-accent"
            >
              <span>{deck.name}</span>
              <Count value={deck.wordCount} />
            </Link>
          ))
        )}
      </div>
      <div className="grid grid-cols-3 gap-1.5 px-1">
        <Stat filter="due" label="Due" value={summary.due} hint="Words with a card due for review now (each word has a hear card and a say card)" />
        <Stat filter="new" label="New" value={summary.new} hint="Words you haven't started yet" />
        <Stat filter="known" label="Known" value={summary.known} hint="Words you can both hear and say: both cards in long-term review" />
      </div>
    </>
  );
}

/** Shown while the query runs. */
export function StudySummarySkeleton() {
  return <p className="px-2.5 text-sm text-muted">Loading decks…</p>;
}

/** A count that opens the word bank showing exactly those words. */
function Stat({ filter, label, value, hint }: { filter: ProgressFilter; label: string; value: number; hint: string }) {
  return (
    <Link
      href={`/bank?status=${filter}`}
      title={`${hint}. Click to see them.`}
      className="rounded-lg border border-line px-1 py-1.5 text-center hover:border-accent hover:text-accent"
    >
      <b className="block font-display text-xl tabular-nums">{value}</b>
      <span className="text-[11px] text-muted">{label}</span>
    </Link>
  );
}

function Count({ value }: { value: number }) {
  return (
    <span className="mt-0.5 shrink-0 rounded-full border border-line bg-bg px-2 text-xs tabular-nums text-muted">{value}</span>
  );
}

function DatabaseError({ message }: { message: string }) {
  return (
    <div role="alert" className="rounded-lg border border-bad px-2.5 py-2 text-sm text-bad">
      <b className="block">Database not connected</b>
      <span className="break-words text-xs">{message}</span>
    </div>
  );
}
