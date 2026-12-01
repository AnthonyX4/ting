"use client";

import { useState, useTransition } from "react";
import { createEpisodeAction } from "@/app/listen/actions";

/** Calls the server action; when it finishes, the page re-renders with the new episode. */
export function MakeEpisodeButton({ deckId, label, primary = false }: { deckId: number; label: string; primary?: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function make() {
    setError(null);
    startTransition(async () => {
      const result = await createEpisodeAction(deckId);
      if (result) setError(result.error);
    });
  }

  const style = primary
    ? "border-accent bg-accent font-semibold text-on-accent"
    : "border-line bg-surface hover:border-accent hover:text-accent";
  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={make}
        disabled={pending}
        className={`rounded-lg border px-3.5 py-[7px] disabled:cursor-wait disabled:opacity-60 ${style}`}
      >
        {pending ? "Writing today's dialogue…" : label}
      </button>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
