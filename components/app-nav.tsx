import { Suspense } from "react";
import { NavLinks } from "@/components/nav-links";
import { StudySummaryPanel, StudySummarySkeleton } from "@/components/study-summary";

/** Left column: brand, page links, decks and study stats. */
export function AppNav() {
  return (
    <nav aria-label="Main" className="flex flex-col gap-[22px] border-r border-line bg-surface px-3.5 py-5">
      <div className="flex items-baseline gap-2 px-2">
        <span lang="zh" className="font-zh text-[26px] text-accent">
          听
        </span>
        <span className="font-display text-xl font-bold">Tīng</span>
      </div>

      <NavLinks />

      <Suspense fallback={<StudySummarySkeleton />}>
        <StudySummaryPanel />
      </Suspense>

      <p className="mt-auto px-2 text-xs text-muted">Learn Mandarin by ear.</p>
    </nav>
  );
}
