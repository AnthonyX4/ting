/** Right column. A placeholder until the AI tutor is built in step 8. */
export function TutorPanel() {
  return (
    <aside aria-label="AI tutor" className="tutor flex min-h-0 flex-col border-l border-line bg-surface">
      <div className="border-b border-line px-[18px] pt-[18px] pb-3">
        <h2 className="text-lg">Tutor</h2>
      </div>
      <div className="flex-1 px-[18px] py-4 text-sm text-muted">
        Ask questions about the current card here. The tutor arrives in step 8.
      </div>
      <form className="flex gap-2 border-t border-line px-[18px] pt-3 pb-[18px]">
        <label htmlFor="ask" className="sr-only">
          Ask the tutor
        </label>
        <input
          id="ask"
          disabled
          placeholder="Ask about this word…"
          className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-2.5 py-2"
        />
        <button
          type="submit"
          disabled
          className="rounded-lg border border-accent bg-accent px-3.5 py-[7px] font-semibold text-on-accent disabled:opacity-50"
        >
          Ask
        </button>
      </form>
    </aside>
  );
}
