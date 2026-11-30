# Tīng (听): Project Spec

> **Status:** planning · **Last updated:** 2026-11-27 (step 2: core tables and app shell) · **Owner:** Anthony
> **Scope:** single-user, runs locally. No sign-in, no public deployment, no Redis (see D9–D11).
> **Working name:** Tīng (听, "listen"). Rename freely.
> **Prototype:** clickable UI with sample data: https://claude.ai/artifact/BedCLCKF2aGcFik4HZcSMM

---

## 1. Overview

Tīng is a desktop-first, single-user web app that runs locally, for learning Mandarin vocabulary **by ear**. You describe a topic or paste English words, an LLM suggests the Mandarin words you need, each suggestion is checked against an open dictionary, and every word gets cached audio. You review words as listening flashcards scheduled by a spaced-repetition algorithm. An AI tutor beside each card answers follow-up questions using what you already know, and a daily listening episode is generated from the words you're due to review.

**Why it exists:** existing tools assume you can read Chinese (Pleco, graded readers) or that someone has already built your deck (Anki, HSK lists). Tīng starts from English words and from sound.

**Why it's a portfolio project:** it shows several distinct LLM integration patterns (structured output, grounding against a dictionary, context-aware chat, generated content) inside a complete full-stack app, rather than a chatbot wrapper.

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
4. Ship in **1–2 weeks** with a readable codebase that the author can explain in an interview.

### Non-goals (v1)
- Reading or writing characters (stroke order, handwriting).
- PDF upload, OCR, or bulk document translation.
- Real-time translation of shows or videos.
- Mobile app (the layout should still work on a tablet).
- Social features, leaderboards, payments.
- User accounts or sign-in (single user only; see D9).
- Public deployment (shown through a README and demo video instead).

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
- Suggested questions: *Break down the tones*, *Another example*, *Say it slower*, *How is X different from Y?*
- Replies are **streamed**. Any Mandarin in a reply is rendered as a pinyin line with a play button.
- **Acceptance:** replies arrive within about 2 s of asking, and every Mandarin sentence in a reply is playable.

### 4.4 Word bank
- A table of all saved words: audio, pinyin, English, characters, deck, source (AI-verified / AI-corrected / HSK), status (New / Learning / Review), and next review date.
- Search by English or pinyin, with or without tone marks.

### 4.5 Daily listening episode *(week 2)*
- A dialogue of about 1 minute (6–10 lines), generated mostly from words that are **due today**, plus 1–2 new words.
- Play line by line or all at once; toggles for pinyin, English and characters.
- Each line shows which due or new words it uses.
- 2–3 multiple-choice comprehension questions, generated together with the dialogue.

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
| Add words | `POST /api/words/generate` | usage limit → AI SDK structured output (Zod schema) → `gpt-6-luna` → CC-CEDICT lookup → pinyin normalization (`pinyin-pro`) → return suggestions | Structured output + grounding |
| Save words | `POST /api/words` | validate → insert word + card → queue audio | Plain CRUD (the extension reuses this) |
| Audio | `GET /api/audio/[id]` | check cache → native recording or `gpt-4o-mini-tts` → Supabase Storage → return URL | Generate once, cache forever |
| Review | server action `gradeCard()` | `ts-fsrs` → update card → insert review log | No AI |
| Tutor | `POST /api/tutor` (streaming) | usage limit → build context (card, dictionary entry, known words) → AI SDK `streamText` | Context-aware chat (small RAG) |
| Listening | `POST /api/episodes` | due words from FSRS → structured output (dialogue + quiz) → TTS per line → cache | Generated content |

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
| Framework | **Next.js** (App Router, TypeScript) | Full-stack in one repo; server actions and route handlers; the author wants to learn it |
| UI | Tailwind CSS (+ shadcn/ui as needed) | Fast, consistent styling; common in the repos reviewed |
| Database / Storage | **Supabase** (cloud free tier) | Managed Postgres and file storage with little setup, and no Docker needed on Windows; Auth is not used |
| LLM | **OpenAI `gpt-6-luna`** via **Vercel AI SDK** | Cheap, structured output and streaming; the AI SDK is the pattern Read Frog and Miteiru use |
| TTS | **OpenAI `gpt-4o-mini-tts`** | Same key; accepts style instructions ("standard Mandarin, clear, slightly slow") |
| Native audio | `hugolpz/audio-cmn` recordings for HSK words | Free, native speakers; reduces TTS calls (check its license before shipping) |
| Dictionary | **CC-CEDICT** | Open Chinese–English dictionary used by Pleco, Miteiru and others |
| Pinyin | **`pinyin-pro`** (MIT) | Accurate, fast, works in Node and the browser; tone and syllable utilities |
| Word segmentation | `@node-rs/jieba` *(only if needed)* | For splitting example sentences into words (word-level highlights, extension) |
| Spaced repetition | **`ts-fsrs`** (MIT) | Modern FSRS algorithm (used by Anki); no hand-written scheduler |
| Vocab lists | `drkameleon/complete-hsk-vocabulary` (JSON) | Level hints and beginner topic seeds (check its license) |
| Usage limits | **Postgres counter** (`ai_usage` table, atomic upsert) behind `lib/usage` + OpenAI dashboard spending limit | One user doesn't need Redis; the table doubles as a cost log (D10) |
| Validation | Zod | Shared schemas for LLM output, API input and forms |
| Testing | Vitest (unit), Playwright (one happy-path end-to-end test) | Test the dictionary check and grading logic without network calls |
| Running it | Local (`npm run dev`) + Supabase cloud free tier | Single-user tool; shown to recruiters through the README and a demo video (D9) |

> Model names and prices change often. Re-check https://developers.openai.com/api/docs/pricing before building.

---

## 7. Data model (core tables created in step 2: `supabase/migrations/…_create_core_tables.sql`)

| Table | Key fields | Notes |
|---|---|---|
| `settings` | `id` (always 1, enforced by a check), `level` (`hsk1-2` / `hsk3` / `hsk4`), `tts_voice` (default `cedar`), `updated_at` | Single row of app settings |
| `decks` | `id`, `name`, `topic` | e.g. "Ordering bubble tea" |
| `words` | `id`, `deck_id`, `hanzi`, `pinyin`, `english`, `example_*`, `source` (`ai_verified` / `ai_corrected` / `ai_phrase` / `hsk` / `extension`), `cedict_id` | One saved vocabulary item; unique on (`hanzi`, `pinyin`) |
| `cards` | `id`, `word_id`, `direction` (`listen` / `speak`), FSRS fields (`due`, `stability`, `difficulty`, `scheduled_days`, `learning_steps`, `reps`, `lapses`, `state` 0–3, `last_review`) | Two cards per word; shaped to match `ts-fsrs`'s `Card` type |
| `review_logs` | `id`, `card_id`, `rating` 1–4, `state`, `due`, `stability`, `difficulty`, `scheduled_days`, `learning_steps`, `reviewed_at` | Used for stats and future FSRS parameter tuning |
| `audio_assets` | `hash` (text + voice), `storage_path`, `source` (`tts` / `native`) | Shared cache; one file per unique text + voice |
| `cedict_entries` | `id`, `simplified`, `traditional`, `pinyin`, `definitions[]` | Loaded once from CC-CEDICT; indexed on `simplified` |
| `episodes` | `id`, `date` (unique), `title`, `lines` (jsonb), `quiz` (jsonb), `word_ids[]` | One per day |
| `tutor_messages` *(optional)* | `id`, `word_id`, `role`, `content` | Only if chat history is kept |
| `ai_usage` | `day`, `endpoint` (`generate` / `tutor` / `tts` / `episode`), `count`; primary key (`day`, `endpoint`) | Daily caps and cost log; incremented with one atomic `insert … on conflict do update … returning count` |

**Single user:** no `user_id` columns. The database is reached only from server code with the secret key (`service_role`, which bypasses RLS), so RLS is enabled with no policies (nothing can read through the publishable key), and each table gets an explicit `grant … to service_role` only. The project still had Supabase's old default (new `public` tables granted to `anon`/`authenticated`), so migration 2 `revoke_public_role_grants` revoked those privileges and changed the default for future tables. Adding accounts later = one migration that adds `user_id` and RLS policies; the `lib/` services contain the change.

---

## 8. AI integration details

### 8.1 Word generation
- **Prompt inputs:** topic or word list, level, count, and the user's existing words (to avoid duplicates).
- **Output:** validated against a Zod schema; if parsing fails, retry once, then show an error.
- **Instructions to the model:** prefer everyday spoken Mandarin (Mainland, Simplified); one example sentence per word; examples built from HSK 1–2 vocabulary.

### 8.2 Grounding against CC-CEDICT
- Normalize pinyin before comparing: tone numbers ↔ tone marks, and neutral tone (e.g. `zi5`).
- Statuses: `verified`, `corrected` (dictionary pinyin wins), `phrase` (all parts found), `dropped`.
- The dictionary entry's definitions are stored with the word and passed to the tutor.

### 8.3 Tutor
- **System prompt:** a patient Mandarin tutor for an English speaker who can't read characters; always include pinyin with tone marks; keep examples within the known-word list where possible; short answers.
- **Context per request:** current word + dictionary entry + up to about 200 known words (pinyin + English).
- Streamed with `streamText`; capped by `lib/usage` (e.g. 200 messages per day) to guard against bugs such as an effect that calls the tutor in a loop.

### 8.4 Listening episode
- **Input:** due words (up to 8) + 1–2 new words + the user's level.
- **Output schema:** `{ title, lines: [{ speaker, hanzi, pinyin, english, wordIds[] }], quiz: [{ question, options[], answerIndex }] }`.
- Audio is generated per line and cached; the episode is stored, so it's generated once per day.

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

Eleven steps (0–10). Each step introduces at most one or two new technologies and follows the learning loop in `HANDOFF.md`. Finishing step 10 = v1 complete.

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
10. **Ship:** polish, a Playwright happy-path test, a README (setup steps, screenshots, architecture diagram) and a 60–90 s demo video.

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

---

## 12. Open questions
- [x] *(Step 1: yes, `cedar` chosen.)* Is OpenAI's Mandarin voice good enough on tones? Test about 12 words against native recordings before committing (D5).
- [x] *(Step 1: `cedar`.)* Which OpenAI voice and instruction prompt sound most natural for single words?
- [ ] Audio provider after OpenAI's TTS models shut down on Jan 6, 2027 (see D12).
- [x] *(Step 2: cloud free tier, project `ting`.)* Supabase cloud free tier vs. local Supabase CLI with Docker Desktop.
- [ ] Daily caps per AI endpoint (starting point: generate 50, tutor 200, TTS 500, episode 3).
- [ ] Licenses of the `audio-cmn` and HSK list datasets; attribution for CC-CEDICT (CC BY-SA).
- [ ] Final app name.
