# Tīng · Mandarin vocabulary by ear

**Proposed MVP for approval · November 30, 2026**

A learner types “ordering tea,” chooses a few Mandarin words, and studies them by ear. When a word is confusing, they can ask a tutor to use it with vocabulary they have already saved. The app runs locally for one learner, with a Next.js server and hosted Supabase Postgres and Storage.

## The five features

| Feature | What the learner can do | Why it earns its place |
| --- | --- | --- |
| Generate vocabulary | Enter an English topic or list. Preview up to five AI suggestions with simplified hanzi, tone-marked pinyin and an English gloss. Save selected words. | High learning value for a small integration. One Zod schema defines usable model output and validates the selection again on the server. The learner decides what to save. |
| Play word audio | Press Play in the bank or on a card. The first play generates Mandarin speech. Subsequent plays of the same input reuse the file. | Moderate effort with a visible payoff. A deterministic object key demonstrates how to avoid repeated provider calls across pages and sessions. |
| Review by ear | Play a due card, recall the meaning, reveal the pinyin, English and hanzi, then choose Again, Hard, Good or Easy. | Moderate effort. Persisting a real scheduling decision teaches more than building a second card direction. The scheduling math belongs to the library. |
| Ask the tutor | On a revealed card, ask a question and read the answer as it streams. Ask a follow-up while on that card. | Moderate effort. One database lookup strategy and one streaming request demonstrate how stored application data can shape an AI response. |
| Browse the word bank | See every saved word, newest first, with pinyin, English, hanzi and Play. Filter the displayed list by English. | Low effort. The bank makes saved data and cached audio easy to inspect in a demo, using the existing database client and the same Play control as Review. |

## How it works

Use the existing Add, Bank and Review pages, design tokens and server-only Supabase client. Use server actions for generation, save and grade, a word-audio handler for playback, and a streaming route for the tutor. Keep provider and database keys on the server.

- **Generate and save.** Call the Vercel AI SDK with a Zod object containing a bounded array of suggestions. Ask the model for tone-marked pinyin directly. A well-formed suggestion can still contain a translation or tone error, so label the preview “AI suggestions.” Save only the selected rows. [AI SDK structured output](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data)
- **Keep the existing schema.** Use one default deck for new words to satisfy the required `deck_id`. Extend the existing `words.source` check in a forward migration to also accept `ai_generated`. New suggestions use that value and a null `cedict_id`. Preserve all prior source values, word links and decks. Save a word and its initial `listen` card together in a database transaction. The existing unique keys on word spelling/reading and card direction make repeat saves safe for a learner’s progress.
- **Cache audio in Storage.** Load the word by ID. Hash a fixed-order encoding of the actual speech inputs (provider/model, voice, instructions, text and output format) with SHA-256. Use the hash as the filename in a private bucket. On a hit, serve the stored clip. On a missing object, synthesize once for that request, upload the result and serve it. A storage or provider failure should leave Play available for retry. The object itself is the cache entry. [AI SDK speech generation](https://ai-sdk.dev/docs/ai-sdk-core/speech)
- **Schedule reviews.** Fetch a `listen` card with `due <= now`, earliest due first, including newly saved cards. Pass its stored state, the chosen rating and the review time to `ts-fsrs` with default parameters. Persist the returned card state and due time before advancing. Existing `speak` cards stay outside this queue. [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs)
- **Retrieve tutor context.** Given the active word ID, fetch its hanzi, pinyin and gloss from Postgres, plus up to five other recently saved words ordered by creation time. Ask for a short answer with pinyin and English, using a saved word where natural. Use the AI SDK’s streaming response and React chat hook. Keep the conversation in component state and start fresh when the card changes. [AI SDK chat](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot)

## What leaves the MVP

| Cut from the product and setup | Reason |
| --- | --- |
| CC-CEDICT import/refresh, dictionary lookups and badges, pinyin normalization, phrase segmentation, native recordings and HSK datasets | These add data dependencies and Mandarin-specific rules. The existing dictionary work already demonstrates ETL and can be preserved on its own. |
| Daily listening episodes, quizzes, example and tutor audio, speaking cards, speech recognition and pitch contours | Each adds a content type or interaction to maintain. A single playable word, one review direction and a text tutor complete the study session. |
| Deck management, study dashboards, chat history, extension, accounts and public deployment | These expand navigation, persistence or operations without improving the core demo. |
| Usage-counter service, background jobs, Redis, embeddings and vector search | Explicit learner actions, a five-word batch, Storage keys and bounded SQL reads cover the use case. |

## Definition of done

From an empty bank, generate tea vocabulary, select two words and reload. Both appear in the bank. Play one there and again in Review using one stored clip. Reveal the card, ask the tutor to combine it with the other saved word, then grade it. After reload, the stored next-due time controls when it returns. Empty, loading and retry states make the same flow understandable on a first run. The author can trace each step from the browser to the database or provider during a short demo.
