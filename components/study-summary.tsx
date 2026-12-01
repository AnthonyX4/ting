import Link from "next/link";
import { connection } from "next/server";
import { getStudySummary, type StudySummary } from "@/lib/study-summary";

/**
 * Decks and Due/New/Known stats, read from the database on every request.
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
        <Stat label="Due" value={summary.due} hint="Cards due for review now (each word has a hear card and a say card)" />
        <Stat label="New" value={summary.new} hint="Cards you haven't studied yet" />
        <Stat label="Known" value={summary.known} hint="Words you can both hear and say: both cards in long-term review" />
      </div>
    </>
  );
}

/** Shown while the query runs. */
export function StudySummarySkeleton() {
  return <p className="px-2.5 text-sm text-muted">Loading decks…</p>;
}

function Stat({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <div title={hint} className="rounded-lg border border-line px-1 py-1.5 text-center">
      <b className="block font-display text-xl tabular-nums">{value}</b>
      <span className="text-[11px] text-muted">{label}</span>
    </div>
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
