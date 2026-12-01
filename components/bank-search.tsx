"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

/**
 * Search box for the word bank. Keeps the search in the URL (?q=…), so the
 * server component re-renders the table, and a search can be bookmarked.
 * Waits 250 ms after typing stops before searching.
 */
export function BankSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [searching, startSearching] = useTransition();

  useEffect(() => {
    if (query === (searchParams.get("q") ?? "")) return;
    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParams);
      if (query.trim()) params.set("q", query.trim());
      else params.delete("q");
      startSearching(() => router.replace(params.size ? `${pathname}?${params}` : pathname));
    }, 250);
    return () => clearTimeout(timer);
  }, [query, searchParams, pathname, router]);

  return (
    <div className="relative w-[min(100%,300px)]">
      <label htmlFor="bank-search" className="sr-only">
        Search words
      </label>
      <input
        id="bank-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search English, pinyin or 汉字…"
        className="w-full rounded-lg border border-line bg-bg px-2.5 py-2 text-ink"
      />
      {searching && (
        <span
          aria-hidden="true"
          className="absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 animate-spin rounded-full border-2 border-accent border-t-transparent motion-reduce:animate-none"
        />
      )}
    </div>
  );
}
