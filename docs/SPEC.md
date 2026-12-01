# Tīng (听): Project Spec

> **Status:** building (steps 0–9 done, step 10 in progress) · **Last updated:** 2026-12-01 (episodes per deck; D23) · **Owner:** Anthony
> **Scope:** single-user, runs locally. No sign-in, no public deployment, no Redis (see D9–D11).
> **Working name:** Tīng (听, "listen"). Rename freely.
> **Prototype:** clickable UI with sample data: https://claude.ai/artifact/BedCLCKF2aGcFik4HZcSMM

---

## 1. Overview

Tīng is a desktop-first, single-user web app that runs locally, for learning Mandarin vocabulary **by ear**. You describe a topic or paste English words, an LLM suggests the Mandarin words you need, each suggestion is checked against an open dictionary, and every word gets cached audio. You review words as listening flashcards scheduled by a spaced-repetition algorithm. An AI tutor beside each card answers follow-up questions using what you already know, and a daily listening episode is generated from the words you're due to review.

**Why it exists:** existing tools assume you can read Chinese (Pleco, graded readers) or that someone has already built your deck (Anki, HSK lists). Tīng starts from English words and from sound.

**Who it's for:** Anthony's own Mandarin study. It started as a portfolio and learning project; since 2026-11-30 it's a personal tool only (D14).

---

## 2. Target user

The first user is the author:

- Can't read or write Chinese characters yet.
- Wants to know **how to say English words in Mandarin**, learning the **sound first** and linking it to the English meaning.
- Studies at a desktop, in sessions of 10–30 minutes.

Design rule that follows from this: **pinyin and audio lead, characters stay secondary** (shown small, or hidden behind toggles).

---

## 3. Goals and non-goals

### Goals (v1)
1. Turn an English topic or word list into verified Mandarin vocabulary with audio, in under 30 seconds.
2. Make reviewing by ear fast: audio-first cards, keyboard-driven, scheduled with FSRS.
3. Answer "how is this different from…?" questions in context, without leaving the card.
4. Ship in **1–2 weeks** with a readable, maintainable codebase; good enough for daily personal use.

### Non-goals (v1)
- Reading or writing characters (stroke order, handwriting).
- PDF upload, OCR, or bulk document translation.
- Real-time translation of shows or videos.
- Mobile app (the layout should still work on a tablet).
- Social features, leaderboards, payments.
- User accounts or sign-in (single user only; see D9).
- Public deployment, a demo video or a recruiter-facing README.

---

## 4. Features

### 4.1 Add words (AI + grounding)
- **Input:** a topic ("ordering bubble tea") or a list of English words, plus a level (HSK 1–2 / 3 / 4) and a word count.
- **Generate:** the LLM returns words as JSON matching a schema: `{ hanzi, pinyin, english, example: { hanzi, pinyin, english } }`.
- **Verify:** look up each word in **CC-CEDICT**.
  - Found → keep, using the **dictionary's pinyin** (it's the source of truth for tones).
  - Found, but the pinyin differs from the LLM's → keep, flag it "pinyin corrected", and show both.
  - Not found as a word, but every part is found (e.g. 少冰) → keep as a phrase, flagged.
  - Not found → drop, and show why.
- **Review the suggestions:** the user checks or unchecks words, then adds them to a deck.
- **Audio:** generated (or fetched from native recordings) for each word and example, then cached.
- **Acceptance:** no word reaches a deck without a dictionary result or a phrase flag.

### 4.2 Listening review (spaced repetition)
- **Two card directions:**
  - *Hear → meaning:* play audio, recall the English, reveal.
  - *English → say it:* see the English, say it aloud, reveal and hear it.
- **Revealed card:** pinyin colour-coded by tone, with a pitch contour; English; characters (small); an example sentence with audio.
- **Grade:** Again / Hard / Good / Easy, each showing its next interval, scheduled with **FSRS** (`ts-fsrs`).
- **Keyboard:** `Space` play · `S` slow · `Enter` reveal · `1–4` grade.
- **Acceptance:** a 20-card session can be done entirely from the keyboard.

### 4.3 AI tutor (context-aware chat)
- A side panel, always visible beside the review card.
- **Context sent with each question:** the current word, its CC-CEDICT entry, and the user's known words (so examples use vocabulary the user already has).
- Suggested questions: *Break down the tones*, *Another example*, *Say it slower* (replays the word at 0.7× locally, no AI call), *How is it different from…* (fills the input for you to finish).
- The panel learns the card's word only when the card is revealed, so the tutor can't give the answer away; it clears after grading. A new word starts a fresh chat; nothing is saved.
- Replies are **streamed**. Any Mandarin in a reply is rendered as a pinyin line with a play button.
- **Acceptance:** replies arrive within about 2 s of asking, and every Mandarin sentence in a reply is playable.

### 4.4 Word bank
- A table of all saved words: audio, pinyin, English, characters, deck, source (AI-verified / AI-corrected / HSK), status (New / Learning / Review), and next review date.
- Search by English, characters, or pinyin with or without tone marks (`lib/bank/search.ts` → generated columns `words.pinyin_compact` / `words.pinyin_plain`); filter by deck (`/bank?deck=<id>`, linked from the left nav). Words are **grouped by deck** in collapsible sections (newest deck first), chosen by Anthony 2026-12-01. Each deck can be **renamed or deleted** and each word **deleted** (`lib/bank/manage.ts`, `app/bank/actions.ts`); deletes cascade deck → words → cards → review logs, confirmed inline (second click), and cached audio is kept for reuse.

### 4.5 Daily listening episode
- One episode **per deck per day** (D23): a dialogue of 6–10 short lines between two people (each with their own voice), set in the deck's topic.
- **Deck picker** on the Listening page; the default is the deck that needs you most (most due words; if nothing is due, the newest deck you haven't started).
- **Words:** the deck's due words first, then its new words, then its other studied words (up to 8), plus up to 2 words due in other decks that the model uses only if they fit the scene.
- **Play all** plays the whole dialogue as one recording (Gemini two-speaker mode, D24), highlighting the line it has probably reached; each line also has its own play button. Toggles for pinyin, English, characters and slower speed. Each line shows which of the words it uses; deck words the model left out are struck through.
- 2–3 multiple-choice comprehension questions in English, generated together with the dialogue.
- Made on request ("Make today's episode"); "Write a new episode" replaces that deck's episode and asks for a different scene than the last one (10 episodes a day in total).

### 4.6 Stretch goals (after v1)
- **Chrome extension:** click words in YouTube captions and save them to the word bank through the same `POST /api/words` endpoint.
- **Voice roleplay:** speech-to-text → LLM → TTS, using mostly known vocabulary.
- **Pronunciation check:** record yourself, transcribe it, and compare against the target pinyin.

---

## 5. Architecture

```
Browser (Next.js client components)
  │  review UI · tutor panel · word bank · listening
  ▼
Next.js server (route handlers + server actions)
  ├── AI layer ──────────── Vercel AI SDK → OpenAI (LLM + TTS)
  ├── Dictionary service ── CC-CEDICT (loaded into Postgres) + pinyin-pro
  ├── Scheduler ─────────── ts-fsrs
  ├── Usage limiter ─────── Postgres counter (daily caps on AI calls)
  ▼
Supabase (cloud free tier, reached only from server code)
  ├── Postgres (words, decks, cards, reviews, episodes, dictionary, usage)
  └── Storage (cached audio files)
```

Everything runs on the author's machine with `npm run dev`. Supabase is used only as a managed Postgres database and file store; its Auth feature is not used.

### Feature → entry point → pipeline

| Feature | Entry point | Pipeline | Integration pattern |
|---|---|---|---|
| Add words | server action `generateAction` (`app/add/actions.ts`) | usage limit → AI SDK `generateText` + `Output.object` (Zod schema) → `gpt-6-luna` → CC-CEDICT check of each word and example sentence → return suggestions | Structured output + grounding |
| Save words | server action `saveAction`; `POST /api/words` added with the extension (stretch) | validate → find/create deck → insert words (duplicates skipped) → trigger creates listen + speak cards | Plain CRUD |
| Audio | `GET /api/audio?text=…` (`app/api/audio/route.ts` → `lib/audio/service.ts`) | cache lookup (`audio_assets`) → native `audio-cmn` recording if the word has one CC-CEDICT reading, else `gpt-4o-mini-tts` (`cedar`, counts against the `tts` cap) → Storage → stream mp3 bytes; also warmed in the background after saving words (`after()` in `saveAction`) | Generate once, cache forever |
| Review | `/review` page (`getQueue()` in `lib/review/queue.ts`) + server action `gradeAction` | `ts-fsrs` (`lib/review/scheduler.ts`) → update card (guarded by `reps`) → insert review log → return the next card | No AI |
| Tutor | `POST /api/tutor` (streaming) | usage limit → build context (card, dictionary entry, known words) → AI SDK `streamText` | Context-aware chat (small RAG) |
| Listening | `createEpisodeAction` (`app/listen/actions.ts` → `lib/episodes/generate.ts`) | focus words from the cards → usage cap → structured output (dialogue + quiz) → CC-CEDICT pinyin per line → `episodes` → TTS per line in two voices (background) | Generated content, grounded like Add words |

### Design principles
- **The LLM proposes, the dictionary decides.** Pinyin and existence checks come from CC-CEDICT, never from the model alone.
- **Generate once, cache forever.** Audio and dictionary lookups are deterministic per input, so cache them by content hash.
- **Keys stay on the server.** `OPENAI_API_KEY` and the Supabase secret key are used only in route handlers or server actions, never with a `NEXT_PUBLIC_` prefix.
- **One AI abstraction.** All model calls go through the Vercel AI SDK, so switching provider is a config change.
- **Thin route handlers.** Logic lives in `lib/` services (`dictionary`, `ai`, `audio`, `scheduler`, `usage`) that can be tested without HTTP.
- **Storage hidden behind interfaces.** Routes call `usage.consume("tutor")` or `dictionary.lookup(hanzi)` without knowing what stores the data, so an implementation can be swapped (e.g. Postgres → Redis) by changing one file.
- **Two layers of cost control.** A monthly spending limit in the OpenAI dashboard is the hard backstop; the `lib/usage` daily caps give friendly in-app errors (HTTP 429) and a usage log.

---

## 6. Tech stack

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js** (App Router, TypeScript) | Full-stack in one repo; server actions and route handlers |
| UI | Tailwind CSS (+ shadcn/ui as needed) | Fast, consistent styling; common in the repos reviewed |
| Database / Storage | **Supabase** (cloud free tier) | Managed Postgres and file storage with little setup, and no Docker needed on Windows; Auth is not used |
| LLM | **OpenAI `gpt-6-luna`** via **Vercel AI SDK** | Cheap, structured output and streaming; the AI SDK is the pattern Read Frog and Miteiru use |
| TTS | **OpenAI `gpt-4o-mini-tts`** | Same key; accepts style instructions ("standard Mandarin, clear, slightly slow") |
| Native audio | `hugolpz/audio-cmn` recordings for HSK words (`64k/hsk/cmn-<hanzi>.mp3`) | Free, native speakers (CC BY-SA; credited in README); reduces TTS calls |
| Dictionary | **CC-CEDICT** | Open Chinese–English dictionary used by Pleco, Miteiru and others |
| Pinyin | **`pinyin-pro`** (MIT) | Accurate, fast, works in Node and the browser; tone and syllable utilities |
| Word segmentation | `@node-rs/jieba` *(only if needed)* | For splitting example sentences into words (word-level highlights, extension) |
| Spaced repetition | **`ts-fsrs`** (MIT) | Modern FSRS algorithm (used by Anki); no hand-written scheduler |
| Vocab lists | `drkameleon/complete-hsk-vocabulary` (JSON) | Level hints and beginner topic seeds (check its license) |
| Usage limits | **Postgres counter** (`ai_usage` table, atomic upsert) behind `lib/usage` + OpenAI dashboard spending limit | One user doesn't need Redis; the table doubles as a cost log (D10) |
| Validation | Zod | Shared schemas for LLM output, API input and forms |
| Testing | Vitest (unit) | Test the dictionary check and grading logic without network calls; no end-to-end tests for a personal tool |
| Running it | Local (`npm run dev`) + Supabase cloud free tier | Single-user personal tool (D9, D14) |

> Model names and prices change often. Re-check https://developers.openai.com/api/docs/pricing before building.

---

## 7. Data model (core tables created in step 2: `supabase/migrations/…_create_core_tables.sql`)

| Table | Key fields | Notes |
|---|---|---|
| `settings` | `id` (always 1, enforced by a check), `level` (`hsk1-2` / `hsk3` / `hsk4`), `tts_voice` (default `cedar`), `updated_at` | Single row of app settings |
| `decks` | `id`, `name`, `topic` | e.g. "Ordering bubble tea" |
| `words` | `id`, `deck_id`, `hanzi`, `pinyin`, `english`, `example_*`, `source` (`ai_verified` / `ai_corrected` / `ai_phrase` / `hsk` / `extension`), `cedict_id` | One saved vocabulary item; unique on (`hanzi`, `pinyin`) |
| `cards` | `id`, `word_id`, `direction` (`listen` / `speak`), FSRS fields (`due`, `stability`, `difficulty`, `scheduled_days`, `learning_steps`, `reps`, `lapses`, `state` 0–3, `last_review`) | Two cards per word, created by the `words_create_cards` trigger (step 4); shaped to match `ts-fsrs`'s `Card` type |
| `review_logs` | `id`, `card_id`, `rating` 1–4, `state`, `due`, `stability`, `difficulty`, `scheduled_days`, `learning_steps`, `reviewed_at` | Used for stats and future FSRS parameter tuning |
| `audio_assets` | `hash` (sha256 of `tts|model|voice|instructions|text` or `native|audio-cmn|text`), `text`, `source` (`tts` / `native`), `storage_path`, `bytes` | Step 5. Index for the private Storage bucket `audio` (mp3 only, 2 MB max); changing model, voice or instructions makes new audio |
| `cedict_entries` | `id`, `simplified`, `traditional`, `pinyin` (CC-CEDICT's numbered form, e.g. `han4 zi4`), `definitions[]`; unique (`simplified`, `traditional`, `pinyin`) | Step 3. Loaded by `npm run db:import-cedict` (about 125k rows, ~50 MB); the unique index also serves lookups by `simplified`. Re-imports upsert on that natural key, so ids and `words.cedict_id` (FK, `on delete set null`) stay valid |
| `episodes` | `id`, `day`, `deck_id` (unique together, nulls not distinct), `title`, `speakers` / `words` / `lines` / `quiz` (jsonb) | Step 9; per deck since D23. One per deck per local day; a new one replaces it. `words` is a snapshot of the focus words; deleting a deck deletes its episodes |
| `tutor_messages` *(not created)* | `id`, `word_id`, `role`, `content` | Not needed: step 8 keeps chats in the page only (D20) |
| `ai_usage` | `day`, `endpoint` (`generate` / `tutor` / `tts` / `episode`), `count`; primary key (`day`, `endpoint`) | Step 4. Daily caps and usage log; `consume_ai_usage(day, endpoint, limit)` increments in one statement only while under the limit and returns NULL at the cap (execute granted to `service_role` only) |

**Single user:** no `user_id` columns. The database is reached only from server code with the secret key (`service_role`, which bypasses RLS), so RLS is enabled with no policies (nothing can read through the publishable key), and each table gets an explicit `grant … to service_role` only (documentation of intent: Supabase's default privileges already give `service_role` all privileges, which is fine because that key never leaves the server). The project still had Supabase's old default (new `public` tables granted to `anon`/`authenticated`), so migration 2 `revoke_public_role_grants` revoked those privileges and changed the default for future tables. Adding accounts later = one migration that adds `user_id` and RLS policies; the `lib/` services contain the change.

---

## 8. AI integration details

### 8.1 Word generation
- **Prompt inputs:** topic or word list, level, count, and the user's existing words (to avoid duplicates).
- **Output:** `{ words: [{ hanzi, pinyin: string[], english, example: { hanzi, pinyin: string[], english } }] }` (`lib/words/schema.ts`), validated by the AI SDK; if parsing fails, retry once, then show an error. Count is enforced in code (OpenAI strict schemas ignore min/max).
- **Instructions to the model:** prefer everyday spoken Mandarin (Mainland, Simplified); one example sentence per word; examples built from HSK 1–2 vocabulary.

### 8.2 Grounding against CC-CEDICT
- **Model output:** pinyin as an array of numbered syllables (`["han4", "zi4"]`), with **dictionary tones, no tone sandhi** (不 = `bu4`, 一 = `yi1`). The array removes the syllable-boundary problem (`māma` could be `ma1 ma5` or `mam a1`).
- **Normalize before comparing** (`toCanonical()` in `lib/dictionary/pinyin.ts`): lowercase, NFC, ü → `v` (`lu:4`, `lü4`, `lǜ` all → `lv4`), missing tone or pinyin-pro's `0` → `5`. Display uses `toToneMarks()`.
- **Statuses** (`groundWord()` in `lib/dictionary/grounding.ts`): `verified` (the model's pinyin matches any dictionary reading), `corrected` (the word exists, the dictionary's reading wins), `phrase` (not one entry, but greedy longest-match splits it into dictionary words of up to 4 characters), `dropped`.
- **When several entries fit**, `pickEntry()` prefers: common word over proper noun (capitalized pinyin) → real word over cross-reference (`variant of`, `see`, `used in`, `surname`) → pinyin-pro's preferred reading → dictionary order. pinyin-pro only breaks ties; it never adds a reading.
- **One query per batch:** `groundWords()` in `lib/dictionary/lookup.ts` fetches every piece any candidate needs in one `in (…)` query, then grounds each word with the pure function.
- The matched entry is linked through `words.cedict_id`, so its definitions can be passed to the tutor.
- **Meaning and example checks (D16):** (A) each suggestion shows its CC-CEDICT definitions beside the model's English (phrases: one gloss per part); (C) the example sentence's Chinese characters are grounded like a phrase, so its pinyin comes from CC-CEDICT and is marked `corrected` if the model's differed, or `unchecked` if some part isn't in the dictionary. The model's English and the sentence's grammar are still not verified.

### 8.3 Tutor
- **Instructions** (`lib/tutor/prompt.ts`): a patient tutor for an English speaker who learns by ear and can't read characters; usually under 120 words, plain text; examples from known words plus at most one or two new ones; say so when unsure.
- **Say blocks:** all Mandarin in a reply is written as `[[zh: 汉字 | English]]` and nowhere else. The model does **not** write the pinyin for these: the panel asks `pinyinAction`, which grounds the characters against CC-CEDICT (pinyin-pro for parts not in the dictionary), same rule as word generation. Each block gets a play button through `/api/audio`.
- **Context per request:** current word + its CC-CEDICT definitions + its example + up to 200 known words (words whose listen card has left New, newest first). Only the last 20 messages are sent.
- Streamed with `streamText` → `toUIMessageStreamResponse`, read in the browser with `useChat`; capped by `lib/usage` (200 messages per day) to guard against bugs such as an effect that calls the tutor in a loop.

### 8.4 Listening episode
- **Input:** the deck's name (the topic), its words + up to 2 due words from other decks (`pickEpisodeWords` in `lib/episodes/select.ts`, each marked due / new / studied / extra), the level from `settings`, and the title of the deck's previous episode (so a new one is a different scene).
- **Model output** (`EpisodeDraft`): `{ title, speakers: { A, B }, lines: [{ speaker, hanzi, english }], quiz: [{ question, options[], answerIndex }] }`. No pinyin and no word ids: the LLM proposes, code decides.
- **Code adds:** pinyin per line from CC-CEDICT (`sentencePinyin`), the focus words in each line (string search), quiz checks and shuffled options. Lines must be speakable (Chinese, ≤ 60 characters).
- Stored in `episodes` (one row per local day and deck). After saving, `after()` warms the audio: first the whole dialogue in one two-speaker request (`getDialogueAudio`, served by `GET /api/episode-audio?deck=&day=`, D24), then each line in its speaker's voice for the per-line buttons. All cached like other audio.

### 8.5 Cost estimate (OpenAI prices as of Nov 2026)
| Item | Unit cost | Typical use |
|---|---|---|
| `gpt-6-luna` | $0.10 / 1M input tokens, $0.50 / 1M output tokens | One generation (about 1k in, 1.5k out) ≈ $0.001 |
| `gpt-4o-mini-tts` | ≈ $0.015 per minute of audio | Word + sentence (about 5 s) ≈ $0.00125; 1,000 words ≈ $1.25 |
| Daily episode | about 2 min of audio + 1 generation | ≈ $0.03/day |

Budget: **$10 of credit** with a monthly spending limit set in the OpenAI dashboard.

---

## 9. Prior art (researched 2026-11-19)

Repos active since Nov 2022 that informed this plan:

| Repo | What it is | What we take from it |
|---|---|---|
| [mengxi-ream/read-frog](https://github.com/mengxi-ream/read-frog) (GPL-3) | AI translation extension with FSRS flashcards | AI SDK provider abstraction; FSRS; extension design for later |
| [hockyy/miteiru](https://github.com/hockyy/miteiru) (CC BY-NC-SA) | Video player with clickable subtitles, pinyin, CC-CEDICT | `pinyin-pro`, `jieba` and CC-CEDICT used together |
| [Andreaswt/mandarin-language-learning-app](https://github.com/Andreaswt/mandarin-language-learning-app) (MIT) | Mobile spoken-Mandarin app | Supabase schema and Edge Functions with an LLM |
| [YANG-Haruka/HaruSpeak](https://github.com/YANG-Haruka/HaruSpeak) (MIT) | Voice conversation practice | Speech-to-text → LLM → TTS loop, for stretch goals |
| [kzw-ai/word-learning-system](https://github.com/kzw-ai/word-learning-system) (MIT) | Adaptive Chinese vocab trainer | Pairs CC-CEDICT with an LLM |
| [artcc/freelingo](https://github.com/artcc/freelingo), [affromero/Sotto](https://github.com/affromero/Sotto) (AGPL / non-commercial) | Full AI course platforms | How multi-user AI apps handle rate limits and job queues (Redis); not needed for a single-user app |

**Gap Tīng fills:** an English-first, sound-first vocabulary flow where LLM output is checked against a dictionary before it reaches your deck. Reuse ideas from GPL/AGPL/non-commercial projects, not their code.

---

## 10. Plan

Eleven steps (0–10). Steps 0–2 followed the learning loop in `HANDOFF.md`; from step 3 on, Claude builds each step end to end (D14). Finishing step 10 = v1 complete.

### Week 1: core loop
0. **Next.js toy page** *(throwaway)*: a server component, a client component, a route handler and a server action.
1. **TTS tone test** *(experiment)*: about 12 words with `gpt-4o-mini-tts` vs native recordings; decides main voice vs fallback.
2. **Repo + database:** Next.js + Tailwind scaffold with the prototype's CSS variables, fonts and three-column layout; Supabase migration from §7; `CLAUDE.md`.
3. **Dictionary service:** load CC-CEDICT into Postgres; lookup + pinyin normalization in `lib/dictionary`, with unit tests.
4. **Generate + save words:** structured output + grounding + the Add Words UI; `lib/usage` daily caps on AI routes.
5. **Audio:** native recording or TTS → Storage, cached by hash; `<PlayButton>`.
6. **Review:** cards + `ts-fsrs` + `gradeCard()` + the review UI with keyboard shortcuts.
7. **Word bank:** table with status and next review; search by English or pinyin.

**End of week 1:** a working app the author can use daily.

### Week 2: AI depth
8. **Tutor panel:** streaming replies with card context.
9. **Daily listening episode + quiz.**
10. **Polish:** fix what daily use shows; README setup notes.

### Stretch
- Chrome extension that captures words from captions · voice roleplay · pronunciation check.

---

## 11. Decisions log

| # | Decision | Alternatives | Reason |
|---|---|---|---|
| D1 | Sound-first, characters secondary | Character-first (like most apps) | Matches the target user: can't read yet, wants to speak |
| D2 | Desktop-first | Mobile-first | Room for the tutor panel beside cards; keyboard reviews; the extension later |
| D3 | Verify LLM output against CC-CEDICT | Trust the LLM | LLMs get tones and rare words wrong; a dictionary is checkable ground truth |
| D4 | FSRS via `ts-fsrs` | SM-2, hand-written | Better scheduling, maintained library, less custom code to defend |
| D5 | OpenAI for LLM + TTS (one key) | Groq/Gemini + edge-tts | Official API, cheap at this scale, $10 credit already bought |
| D6 | Vercel AI SDK, not the OpenAI SDK directly | OpenAI SDK | Provider-agnostic; built-in streaming and structured output |
| D7 | Cache audio by content hash in Supabase Storage | Generate on every play | Cost and latency; the same word is played hundreds of times |
| D8 | Chrome extension deferred to stretch | In core scope | Keeps v1 shippable in 1–2 weeks; the "save word" API is ready for it |
| D9 | Local-only, single user, no sign-in | Supabase Auth + RLS + Vercel deploy | Saves about 2 days for the AI features; JWT auth and route ownership checks are already shown in Raptors Pick'em and the sneaker store; adding accounts later is one migration |
| D10 | No Redis; daily AI caps via a Postgres counter behind `lib/usage` | Redis rate limiting / caching | With one user, every Redis job is already covered (Postgres, Storage, OpenAI spending limit); the interface allows swapping to Redis if ever needed. Redis is better learned in Raptors Pick'em (leaderboard sorted sets, chat pub/sub) |
| D11 | No separate Python/FastAPI backend | FastAPI + Next.js frontend | Everything needed is in TypeScript; one repo, one language; revisit only if a stretch goal needs a Python-only model |
| D12 | OpenAI only for TTS for now (`gpt-4o-mini-tts`, voice `cedar`) | Gemini 3.8 Flash TTS now; mix providers | One key, simplest; voice passed the tone test. `gpt-4o-mini-tts` shuts down Jan 6, 2027 and its named replacement doesn't support `/v1/audio/speech`; cached audio survives, and the AI SDK makes switching provider a one-line change in `lib/audio` |
| D13 | CC-CEDICT in Postgres, upserted on its natural key by a re-runnable import script; grounding as pure functions | Load into memory at startup; wipe-and-reload; CSV + `psql COPY` | Lookups and step 7 search stay in SQL; re-imports keep `words.cedict_id` valid; supabase-js reuses the app's client (no `psql` or database password needed); pure functions are unit-tested with Vitest without a database |
| D14 | Personal tool only; the learning loop ends and Claude builds each step end to end (2026-11-30) | Keep it as a resume + learning project | Scope grew beyond what Anthony wanted for a resume piece; his resume gets a separate, much simpler MVP. Tīng stays for his own Mandarin study, so demo video, recruiter README and Playwright test are dropped |
| D15 | Add Words uses server actions (`generateAction`, `saveAction`); `POST /api/words` is added only with the Chrome extension | Route handlers now | Our own UI calling our own server is what server actions are for (step 0 notes); a route handler is only needed for outside callers |
| D16 | Meaning/sentence checks A + C: show CC-CEDICT definitions; ground example-sentence pinyin | B: embedding match of English vs definitions; D: Tatoeba sentences; E: second model as judge | Cheap and reuses step 3; B and D can be added if wrong senses or bad sentences show up in daily use |
| D17 | Audio by text (`GET /api/audio?text=`), native recording only when CC-CEDICT gives the word a single reading; bucket private, bytes streamed by the server | `GET /api/audio/[wordId]`; native whenever the file exists; public bucket URLs | Unsaved suggestions and example sentences have no id; audio-cmn files are named by characters only, so a polyphone (行 xíng/háng) could play the wrong reading; a private bucket keeps the single-user database closed |
| D18 | Review queue: due cards first → up to 20 new cards/day → learning cards due within 20 min; a word's `speak` card starts only after its `listen` card graduates to Review; `ts-fsrs` 5.4.2 with default parameters (90% retention, steps 1m/10m) and fuzz off | `ts-fsrs` 6 (needs Node 24); Anki-style sibling burying; fuzz on | Recognise a word before producing it, and never see both directions back to back; v5 runs on Node 20+; without fuzz the interval on each grade button is exactly what you get |
| D19 | Word bank search via two generated columns on `words` (`pinyin_compact` = no spaces, `pinyin_plain` = + no tones, ü → v) and one PostgREST `or` filter; search lives in the URL (`?q=`, `?deck=`) | `unaccent` extension; pg_trgm index; client-side filtering | `translate()` is immutable, so a generated column works without extensions; a few hundred rows need no index; URL state makes the server component the single source of the table |
| D20 | Tutor marks Mandarin as say blocks `[[zh: 汉字 \| English]]`; pinyin comes from CC-CEDICT via a server action; chat is not stored; the word is shared with the panel through React context and only after reveal | Model writes pinyin; tool calling for each sentence; JSON replies; saving chats | Keeps "the LLM proposes, the dictionary decides" for tutor sentences too; plain tagged text streams naturally and degrades to readable text; a personal tool doesn't need chat history |
| D21 | Episode made by a server action on request, stored per day; the model writes only characters and English, code adds CC-CEDICT pinyin and finds the focus words in each line; speaker B gets a second voice (`marin`) | `POST /api/episodes` route; generate automatically on page visit; model-supplied `wordIds` and pinyin; one voice | Our own UI, so a server action fits (as in Add words); generating only on click avoids surprise cost; string search can't claim a word that isn't there; two voices make it clear who's speaking |
| D22 | TTS provider is a setting (`TTS_PROVIDER=google|openai`); Google `gemini-3.8-flash-tts` is the default since the round 2 tone test (Kore clearly better than cedar; Charon is speaker B); needs the paid tier (free: 10 clips a day); cached audio from either provider is reused; WAV stored as is | Move to OpenAI's Realtime API (`gpt-realtime-2.1-mini`, WebSocket, no `/v1/audio/speech`); switch blind; transcode WAV to MP3; regenerate all cached audio | Same AI SDK `generateSpeech` call, so the switch is one setting; Mandarin tones are the product, so they're tested by ear first; keeping old audio costs nothing and avoids re-paying; WAV plays everywhere and stays far under the 2 MB limit |
| D23 | Episodes per deck: a deck picker (default: most due words, else the newest unstarted deck); the deck's words, due first, plus up to 2 optional due words from other decks; the deck's previous title in the prompt; one per deck per day | Due words from all decks (step 9); deck only, ignoring the schedule | Decks are situations, so one deck makes a coherent scene that's easier to follow by ear; the default deck and the extras keep the review schedule in charge; the previous title stops repeats |
| D24 | Episode "Play all" = the whole dialogue in one Gemini two-speaker request (voices Kore / Charon, per-turn speaker), highlighting lines by estimated position (line length + pause); per-line buttons keep separate clips; OpenAI falls back to line by line | One request per line (step 9); timestamps per line | Separate requests made the same speaker sound like different people from line to line (Anthony heard "so many different voices"); one request keeps the voices steady and the turn-taking natural. Gemini returns no timestamps, so the highlight is an estimate. Bucket limit raised to 10 MB for the longer WAV |
| D25 | Decks page (Anki-style: due / new cards per deck, Study → `/review?deck=`); deck study uses the normal FSRS queue filtered to the deck, with the daily new-card limit shared by all decks; every review session opens on a preview: due count only, new words with pinyin, English, audio and example | Practice-only cramming that ignores the schedule; preview with answers for every card | Anthony learns by topic, so studying a deck is natural, and grades should still count (his choice). Showing due cards' answers right before testing them would spoil the test, so only new words are previewed (his choice) |
| D26 | Practice a deck any time (`/practice?deck=`): every word as a hear → meaning card in shuffled order, Again (back after 3 other words) / Got it (done), round ends when all are done; nothing saved, so the FSRS schedule is untouched. Offered on the Decks page and on a deck's "All caught up" screen | Let Study pull cards forward (review early) | Anthony found it frustrating that a studied deck couldn't be studied again. Reviewing early would teach FSRS wrong intervals; separate practice keeps the schedule honest (Anki's custom study works the same way) |

---

## 12. Open questions
- [x] *(Step 1: yes, `cedar` chosen.)* Is OpenAI's Mandarin voice good enough on tones? Test about 12 words against native recordings before committing (D5).
- [x] *(Step 1: `cedar`.)* Which OpenAI voice and instruction prompt sound most natural for single words?
- [x] Audio provider after OpenAI's TTS models shut down on Jan 6, 2027 (see D12). *(Step 10: Google Gemini TTS, voice Kore, chosen by the round 2 tone test; default since 2026-12-01 (D22).)*
- [x] *(Step 2: cloud free tier, project `ting`.)* Supabase cloud free tier vs. local Supabase CLI with Docker Desktop.
- [x] *(Step 4: in `lib/usage.ts`; adjust there.)* Daily caps per AI endpoint: generate 50, tutor 200, TTS 500, episode 10 (was 3 before episodes per deck).
- [ ] Licence of the HSK list dataset. *(Done: CC-CEDICT CC BY-SA 4.0 and audio-cmn CC BY-SA, both credited in README.)*
- [ ] Final app name.
