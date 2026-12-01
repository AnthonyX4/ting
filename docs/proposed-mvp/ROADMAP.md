# Tīng · Development roadmap

**Proposed sequence for the five-feature MVP.** Start implementation after approval of the [spec](SPEC.md).

## Repository findings

| Current evidence | Recommendation |
| --- | --- |
| The root Next.js app has styled navigation, a server-only Supabase client and real database reads for the sidebar. Add, Review, Bank, Listening and the tutor panel are placeholders. | Reuse the styling, navigation and client. Reduce navigation to Add, Bank and Review. Mount the tutor on Review and retire the deck/stat sidebar from the active UI. |
| Three SQL migrations define the core tables, role grants and dictionary links. The handoff records 125,497 hosted dictionary entries. The dictionary code, tests, scripts and migration include uncommitted work. | Preserve the working tree in a recoverable snapshot before retiring anything. Keep the migration chain and hosted data. Remove the import from everyday setup and keep the dictionary modules outside the MVP runtime. |
| The speech experiment already has a server-side synthesis call and the author's voice comparison. Its cache uses local files. AI SDK, Zod and FSRS are absent from the root app's direct dependencies. | Reuse the experiment's Mandarin prompt and call pattern. Choose one supported voice/model when wiring Storage. The tested OpenAI model has a January 6, 2027 shutdown date. [OpenAI deprecations](https://developers.openai.com/api/docs/deprecations) |

## Build order

| Milestone | Work and exit check | Interview question to answer from the code |
| --- | --- | --- |
| 1. Generate → save → browse | Reconcile README, HANDOFF and project instructions with the approved spec. Use one default deck and widen the source check. Wire Add to structured generation and Bank to a real query. Save two selections, refresh and save one again. Each word has one listening card and keeps its existing progress. | Where does validation happen, what can the model still get wrong, and what makes a repeated save safe? |
| 2. Play → replay | Wire one Play control to on-demand synthesis and private Storage. Try a new word, then replay it after reloading. A second play of the same inputs makes zero TTS calls. | Which inputs identify a recording, and what happens if the voice changes? |
| 3. Hear → reveal → grade | Wire Review to the due query, reuse Play, and persist the result of one FSRS rating. Verify the new due time survives refresh and the card returns when due. Show a clear end state when the queue is empty. | Which fields does the library decide, and which state must the app persist? |
| 4. Retrieve → stream → demo | Wire the review tutor to the two bounded Postgres reads. With two saved words, see a reply arrive incrementally and ask a follow-up. Test the full study session, check keyboard focus and error feedback, then record a 60–90 second walkthrough alongside the README setup steps. | Which rows reach the model, why those rows, and how does the reply reach the screen before it finishes? |

After each milestone, trace one real request in the relevant files and record a short explanation in the existing learning log. Use the finished interaction and that explanation as the checkpoint for moving on.

## Focused verification

- Use Vitest with a stubbed model to reject malformed suggestions. Against disposable data, check that saving the same choice twice preserves one word, one listening card and its schedule.
- With a stubbed speech provider, check the miss followed by a hit, and that a changed voice produces a different key.
- With a fixed review time, grade a due card and reload it. Compare the stored state and due time to the result returned by the installed FSRS version.
- Run one manual end-to-end demo with real providers, including tutor context, streaming and replay, plus the existing typecheck, lint and build. This milestone needs no new browser testing framework.
