# Handoff: Tīng (Mandarin-by-ear app)

> Last session: 2026-12-01 (step 5 audio done and verified; next: step 6 review. Tīng is a **personal tool**, not a learning or resume project). Read this first, then `docs/SPEC.md` for full detail.
> Project folder: `C:\2026 Projects\language-learning-app` (is the git repo `github.com/AnthonyX4/ting`; the Next.js app lives at the root; `sandbox/` and `experiments/` are throwaway and git-ignored or excluded).

## What the project is (one paragraph)
A desktop-first, **single-user, local-only** Next.js web app for learning Mandarin vocabulary **by ear**, for a learner who can't read characters. Type an English topic or word list → the LLM suggests Mandarin words as structured JSON → each word is **checked against CC-CEDICT** (the dictionary's pinyin wins) → audio is generated once and cached → you review with audio-first flashcards scheduled by **FSRS**, with an **AI tutor panel** beside each card. Week 2 adds a **daily listening episode** built from due words. **Since 2026-11-30 it's a personal tool** for Anthony's own Mandarin study: not a resume project, and no longer a learning exercise. (His resume gets a separate, much smaller MVP project.)

## Decided
- **Scope v1:** Add words (generate + verify) · listening review (Hear → meaning / English → say it, keyboard-driven) · tutor panel · word bank · (week 2) listening episode. Chrome extension, voice roleplay and pronunciation checks are **stretch goals**.
- **Out of scope:** reading/writing characters, PDF/OCR, live show translation, mobile, **user accounts/sign-in, public deployment**.
- **Stack:** Next.js (App Router, TypeScript) · Supabase cloud free tier (**Postgres + Storage only**, reached from server code; Auth not used) · OpenAI through the **Vercel AI SDK** (`gpt-6-luna` for text, `gpt-4o-mini-tts` for audio) · CC-CEDICT · `pinyin-pro` · `ts-fsrs` · Zod · Tailwind · Vitest.
- **Local-only, no sign-in (D9).** Single user, run with `npm run dev`. No `user_id` columns, no RLS policies. Personal use only.
- **No Redis (D10).** Daily AI caps use a Postgres counter (`ai_usage` table, atomic upsert) behind `lib/usage`, plus the OpenAI dashboard spending limit as the hard backstop.
- **No FastAPI / Python backend (D11).** Route handlers + server actions + `lib/` services replace it. A small Python service is only considered later if a stretch goal needs a Python-only model (e.g. local Whisper/VAD).
- **TTS voice: `cedar` with `gpt-4o-mini-tts` (chosen in the step 1 tone test).** Native `audio-cmn` recordings play first when one exists (plan from SPEC; Anthony can revisit).
- **Audio provider: OpenAI only for now (decided 2026-11-26).** `gpt-4o-mini-tts` (and `tts-1`/`tts-1-hd`) shut down on **Jan 6, 2027**; OpenAI's named replacement `gpt-realtime-2.1-mini` does not support `/v1/audio/speech`. Audio is cached, so generated files survive the shutdown, but new words after that date need another provider. Revisit before Jan 6: the AI SDK's `generateSpeech` also supports Google `gemini-3.8-flash-tts`, so switching is one line in `lib/audio`. Native `audio-cmn` recordings cover most HSK words.
- **Budget:** $10 of OpenAI credit already bought. Set a monthly spending limit; keys stay server-side only.
- **Principles:** the LLM proposes, the dictionary decides · generate audio once and cache it by content hash · thin route handlers, logic in `lib/` services · storage hidden behind service interfaces so implementations can be swapped.
- Full decisions log (D1–D17): SPEC.md §11.

## Artifacts
- `docs/SPEC.md`: full spec (features, architecture, endpoints, draft data model, AI details, costs, prior art, plan, open questions). Also in the claude.ai Project as `claude/SPEC.md`.
- Clickable prototype with sample data: https://claude.ai/artifact/BedCLCKF2aGcFik4HZcSMM (Review, Add words, Word bank, Listening, Under the hood, Tutor panel).
- **Local copy of the prototype:** `docs/prototype/ting-prototype.html`. It's one self-contained file: open it in a browser. **Anthony likes this UI, so the real app should match its look and layout.**

## UI design reference (from the prototype)
- **Layout:** three columns on desktop: left nav (sections, decks, Due/New/Known stats) · main study area · right tutor panel (always visible). Collapses below about 1100px.
- **Sound-first presentation:** large pinyin colour-coded by tone with a small **pitch-contour SVG** under each syllable; English below; characters small and muted, with a "characters" chip; a big round play button.
- **Tone colours (Pleco convention):** tone 1 red, tone 2 green, tone 3 blue, tone 4 purple, neutral grey. Brighter versions in dark mode.
- **Colour tokens:** cool grey-green neutrals with a jade accent (`--accent` #0b7a68 light / #3cc0a5 dark); full light and dark themes defined as CSS variables in `:root`.
- **Fonts:** Bricolage Grotesque (headings), IBM Plex Sans (body), IBM Plex Mono (code/keys), Noto Sans SC (Chinese).
- **Components to port:** grade buttons showing the next interval and key number · keyboard-hint row (`kbd` style) · status pills (New/Learning/Review) · dictionary badges (✓ In CC-CEDICT / Pinyin corrected / Not found · dropped) · generation step list · tutor message with an inline "say" block (play + pinyin + English) · suggested-question chips.
- When building the real app, reuse the CSS variables and the `toneOf()` / `contour()` / `pinyinHTML()` helpers from the prototype as the basis for React components (e.g. `<Pinyin syllables={…} />`, `<PlayButton text={…} />`).

## How we work (from 2026-11-30)
The learning loop (primer → Anthony designs → walkthrough → hands-on → explain-back) has **ended**. Steps 0–2 used it; `LEARNING.md` is kept as an archive.
- **Claude builds each step end to end:** decides implementation details itself, tests, and verifies database changes through the Supabase connector.
- **Anthony runs the Windows-only commands and uses the app.** These are `npm install`, `db:push`, imports, and OpenAI calls (OpenAI and mdbg.net aren't reachable from Claude's shells).
- **Ask Anthony only about product choices** (what the app does or how it looks), not implementation.
- **Reports:** a short summary of what changed and the exact commands to run. No primers, design questions or explain-backs.
- **Code:** stays readable and tested where correctness matters (grounding, scheduling), but doesn't need to be defensible in an interview.

## Build roadmap (in order: finishing step 10 = v1 complete)

| # | Step | Builds |
|---|---|---|
| 0 | Next.js toy page *(throwaway, done)* | Server/client components, route handler, server action |
| 1 | TTS tone test *(experiment, done)* | ~12 words with `gpt-4o-mini-tts` vs `hugolpz/audio-cmn`; picked `cedar` |
| 2 | Repo + database *(done)* | Next.js + Tailwind scaffold with the prototype's look; core tables; server-only Supabase client |
| 3 | Dictionary service *(done)* | CC-CEDICT import into Postgres; `lib/dictionary` normalization + grounding with unit tests |
| 4 | Generate + save words *(done)* | Server actions `generateAction` / `saveAction`, Add Words UI, `lib/words`, `lib/usage` daily caps, cards trigger |
| 5 | Audio *(done)* | `GET /api/audio?text=`: cache → native recording (single-reading words) or TTS → private Storage; `<PlayButton>` |
| 6 | Review | Cards + `gradeCard()` server action (`ts-fsrs`) + review UI with keyboard shortcuts, `<Pinyin>` tone colours/contours |
| 7 | Word bank | Table with status/next review; search by English or pinyin (with/without tones) |
| — | **End of week 1** | **A working app Anthony can use daily** |
| 8 | AI tutor | `POST /api/tutor` streaming, context = card + dictionary entry + known words; "say" blocks |
| 9 | Daily listening episode | `POST /api/episodes`: due words → dialogue + quiz (structured output) → TTS per line → stored once per day |
| 10 | Polish | Fix what daily use shows; README setup notes. (No demo video, recruiter README or Playwright test: not needed for a personal tool.) |

Stretch after v1: Chrome extension (reuses `POST /api/words`) · voice roleplay · pronunciation check.

## Progress
- **Step 0 done (2026-11-26).** Toy page in `sandbox/` (throwaway): server component list, `MeaningToggle` client component, `addWordAction` server action + `revalidatePath`, `GET /api/wordlist`, all through `lib/words.ts` (in-memory array on `globalThis`). Anthony's explain-back is in `LEARNING.md` at the repo root.
- Version notes learned in step 0: create-next-app gives **Next.js 16.4** with **Cache Components on by default** (`cacheComponents: true`), so GET route handlers and pages with no runtime data are prerendered in production builds. `LayoutProps`/`PageProps` are generated types: run `npm run dev` or `npx next typegen` once in a fresh clone. Run `npm install` on Windows, not from the Linux VM shell (native binaries differ). Deleting files in the project folder from Claude's shell needs permission, so edit files in place.
- Anthony prefers short, concrete instructions (exact files and steps).
- **Step 1 done (2026-11-26).** Tone test in `experiments/tts-tone-test/` (throwaway): `words.mjs` = 12 tone-test words, `generate.mjs` = native download + OpenAI `marin`/`cedar` via AI SDK `generateSpeech` (with `instructions`) + builds `compare.html`. Anthony listened and picked **cedar**. The only parts that carry into the app are the `generateSpeech` call, "skip if already generated" caching, and the key read from `OPENAI_API_KEY` server-side (all reused in step 5 `lib/audio`). OpenAI isn't reachable from Claude's shell, so Anthony runs OpenAI calls on Windows.
- Anthony wants to reach the real app quickly: steps 0–1 were the only throwaway steps; everything from step 2 on is the real project.
- **Step 2 built (2026-11-27), waiting for Anthony's first run.** Supabase project `ting` created (ref `weijdqdymarifxcgwdmc`, West US Oregon, free plan); Supabase plugin added to Claude (MCP not yet authenticated). Built at repo root: Next.js 16.4.6 app (config reused from create-next-app via sandbox), prototype tokens in `app/globals.css` mapped to Tailwind with `@theme`, fonts via `next/font`, 3-column shell (`components/app-nav.tsx`, `nav-links.tsx` client, `study-summary.tsx` streamed in `<Suspense>` with `connection()`, `tutor-panel.tsx` placeholder), placeholder pages `/review` `/add` `/bank` `/listen` (`/` redirects to `/review`), `lib/supabase/server.ts` (`getSupabase()`, secret key, `server-only`), `lib/study-summary.ts` (decks + Due/New/Known counts). Supabase CLI v3.4.0 as devDependency; `supabase/config.jsonc` (v3 uses JSONC) and migration `20261127223337_create_core_tables.sql` (settings, decks, words, cards, review_logs; RLS on, no policies, grants to `service_role`). Verified by Claude: migration on Postgres 16 (inserts, cascades, anon denied), `tsc`, `eslint`, `next build` (all routes partial prerender), page renders the "Database not connected" state; light/dark screenshots match the prototype. `CLAUDE.md` and `README.md` written.
- Decisions in step 2: each word gets **two cards**, `listen` (hear → meaning) and `speak` (see English → say it); `words.source` adds `ai_phrase`; `words` unique on (hanzi, pinyin) across decks; tables added per step (cedict_entries step 3, ai_usage step 4, audio_assets step 5, episodes step 9). Audio cache = Postgres `audio_assets` index + Supabase Storage files, keyed by sha256(model|voice|instructions|text); no Redis.

- **Step 2 first run done (2026-11-29).** Anthony ran npm install (PowerShell needed `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` or `npm.cmd`), filled `.env.local`, linked the CLI and pushed; the app shows "No decks yet". Supabase connector (MCP) now connected for Claude. Verified via MCP: both migrations applied, 5 tables with RLS. Finding: the project still had Supabase's OLD default privileges (anon/authenticated got full grants on new public tables), contrary to the changelog note Claude relied on. Anthony's hands-on change: migration 2 `revoke_public_role_grants` (revoke from anon/authenticated + `alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated`); verified only `service_role` has grants now. Lesson: verify grants after every new table.

- **Step 2 done (2026-11-30).** Explain-back saved in `LEARNING.md`. Claude also gave a long walkthrough (Supabase two roads in: app via Data API + secret key vs CLI via direct Postgres; config files; `db push` + history table; migration 1 line by line; three locks: key, GRANT, RLS; `<Suspense>` + `connection()`). Anthony asked good follow-ups on npm scripts, Suspense, RLS vs policies and least privilege; he learns best from concrete file/line references.

- **Step 3 built (2026-11-30).** Anthony's goals for design choices: **ship fast**, but the app is for **daily use for months** (so re-imports must be safe), and step 3 should showcase **grounding LLM output** and a **data pipeline**; budget about 1 day. He asked Claude to suggest answers to the design questions, then said "just start", so the suggested answers were taken as the design (SPEC 8.2 and D13). Built:
  - Migration `20261130174738_create_cedict_entries.sql`: `cedict_entries` (numbered CC-CEDICT pinyin, `definitions text[]`, unique (simplified, traditional, pinyin), which also serves lookups by simplified), FK `words.cedict_id` → `on delete set null` + index, RLS on, grant select/insert/update to service_role. Verified by Claude on local Postgres 16 with Supabase-like roles: upsert keeps ids, FK set-null, anon denied, index used for `simplified in (…)`.
  - `lib/dictionary/`: `types.ts`, `pinyin.ts` (`toCanonical`, `toToneMarks`), `parse-cedict.ts` (merges duplicate keys, reports malformed lines), `grounding.ts` (`groundWord`, greedy `splitIntoWords` up to 4 chars, `pickEntry` tie-breakers, `lookupKeysFor`), `lookup.ts` (server-only: `lookupEntries`, `groundWords` = one query per batch). 40 Vitest tests next to the files; mutation-checked (removing each tie-breaker rule fails a test).
  - `scripts/import-cedict.ts` (download once to git-ignored `data/cedict/`, parse, upsert in 1,000-row batches; `npm run db:import-cedict`), `scripts/try-grounding.ts` (`npm run dict:try`, smoke test on the real DB). Both run with `tsx --conditions=react-server --env-file=.env.local` so `import "server-only"` is a no-op and the app's `getSupabase()` is reused.
  - `package.json`: `pinyin-pro` 3.29.5; dev `vitest` 5.1.2 (needs Node ≥ 22.12, and `@types/node` bumped to ^22 for its peer range), `tsx` 4.23.15; scripts `test`, `test:watch`, `db:import-cedict`, `dict:try`.
  - Checked by Claude in a scratch copy: all tests pass, `tsc`, `eslint` (repo config), and a local bulk load of all 125,049 real entries (≈3 s, ≈50 MB, ids stable on re-load). The supabase-js request path itself was not run by Claude (mdbg.net and the hosted API aren't reachable from Claude's shells).
  - Findings: CC-CEDICT is now **CC BY-SA 4.0**; it writes ü as `u:` (pinyin-pro doesn't understand that, hence the `v` replacement) and neutral tone as 5 (pinyin-pro uses 0); about 1,000 entries share simplified + pinyin with different traditional forms (handled by `pickEntry`). **For step 4's prompt:** ask for numbered syllables with dictionary tones and no tone sandhi (不客气 as `bu2` gets "corrected" to `bu4`; 一点儿 as `er5` gets corrected to `r5`, which is fine).
  - Grants finding: Supabase's default privileges give `service_role` ALL privileges on every table (migration 1's narrower grants don't restrict anything). Decided: accept it, since the secret key is the boundary; CLAUDE.md and SPEC now say so.

- **Step 3 run + verified (2026-11-30).** Anthony ran `npm install`, `db:push`, `db:import-cedict` (downloaded the live CC-CEDICT: 125,497 entries, 0 merged, 0 malformed) and `dict:try` (all four statuses as expected). Verified via the Supabase connector: 3 migrations listed; `cedict_entries` 125,497 rows (all keys distinct), 30 MB; RLS on, 0 policies, only `service_role` has grants; FK `words_cedict_id_fkey … ON DELETE SET NULL` and `words_cedict_id_idx`; `explain analyze` of the grounding lookup uses the unique index (0.25 ms). Advisors: only the expected INFO lints (RLS without policies; unused indexes on an empty app). Real-data example worth a test: 绿 has both `lu:4` (green) and `lu4` (used in names), which `toCanonical` keeps apart (`lv4` vs `lu4`).

- **Step 3 done (2026-11-30).** No hands-on or explain-back (learning loop ended the same day). Claude added the 绿 regression test itself (`lü4` → "green", `lu4` → "used in names").
- **Project direction changed (2026-11-30):** Tīng is for Anthony's personal use only; the resume gets a separate, simpler MVP. Docs updated: this file, `CLAUDE.md`, SPEC (§1, §3, §6, §10, D14), `LEARNING.md` (archived).
- **Checking the LLM's English and example sentences: decided A + C (D16).** A = show CC-CEDICT definitions beside the model's English; C = ground the example sentence so its pinyin comes from the dictionary. B (embedding sense match, also fixes the 绿 `lu4` case) and D (Tatoeba sentences, CC BY 2.0 FR) stay available if daily use shows the need.
- **Step 4 built (2026-11-30), waiting for Anthony's run.** Anthony said "continue" without choosing, so Claude took its own suggestion (A + C).
  - Migration `20261130235543_add_words_support.sql`: `ai_usage` + `consume_ai_usage(p_day, p_endpoint, p_limit)` (one-statement capped increment, returns NULL at the cap; execute revoked from public/anon/authenticated, granted to service_role; `search_path=''`), trigger `words_create_cards` (listen + speak card for every new word). Verified on local Postgres 16 with Supabase-like default privileges: cap stops at the limit and resets per day, 2 cards per word, duplicate insert adds none, anon/authenticated denied.
  - `lib/ai.ts` (`TEXT_MODEL = openai("gpt-6-luna")`), `lib/usage.ts` (`DAILY_LIMITS`, `consumeUsage`, `UsageLimitError`; day = local date of the machine running the app), `lib/words/`: `schema.ts` (Zod: `GenerateInput`, `GeneratedWords`, `Suggestion`, `SaveWordsInput`), `prompt.ts`, `suggestions.ts` (pure mapping, A + C), `generate.ts` (cap → `generateText` + `Output.object` with one retry on `NoObjectGeneratedError` → one batched `groundWords()` for words + examples), `store.ts` (`getSavedWords`, `saveWords`: find/create deck by name, upsert words `ignoreDuplicates`). `lib/dictionary/lookup.ts` now splits keys into chunks of 100 per request (example sentences add many keys; the lookup is a GET with keys in the URL).
  - UI: `app/add/actions.ts` (server actions, Zod-validated input, errors → messages), `app/add/page.tsx`, `components/add-words.tsx` (form + "Try" chips, progress list, results with tone-coloured pinyin, dictionary definitions, status chips, example sentence with its check, deck name + Add button, raw JSON), `components/pinyin.tsx` (`<Pinyin text>` tone colours; contours come in step 6).
  - Deps: `ai` 7.0.186, `@ai-sdk/openai` 4.0.126, `zod` 4.6.7 (AI SDK v7: `generateObject` still exists, but the docs recommend `generateText` + `Output.object`).
  - Checked by Claude in a scratch copy: 59 Vitest tests (incl. `generate.test.ts` running the real AI SDK against `MockLanguageModelV4`: schema parsing, retry, count limit, cap blocks the model call), `tsc`, `eslint`, `next build`; screenshots of the page (empty, generating, results, saved; light + dark) with stubbed data. Not run by Claude: the real OpenAI call and the real Supabase writes (not reachable from Claude's shells).

- **Step 4 run + verified (2026-11-30).** Anthony generated "ordering at a chinese dim sum restaurant" and added 6 words (点心 corrected to `diǎn xin`; example pinyin corrections shown). Verified via the Supabase connector: 4 migrations; `ai_usage` = 1 generate today, RLS on, only `service_role` has table grants and function execute (`search_path=""`); trigger `words_create_cards` on words; 6 words all linked to CC-CEDICT (`ai_verified`/`ai_corrected`), 12 cards, every word has exactly 2; advisors only the expected INFO lints. Fixed the nav deck-count badge stretching when a deck name wraps (`components/study-summary.tsx`). Observed: the model sometimes reuses the same example sentence for two words (要 and 这个); fine for now.

- **Steps 3–4 committed (2026-11-30)** as `938ed68`.
- **Step 5 built (2026-12-01), waiting for Anthony's run.**
  - Migration `20261201045400_create_audio_cache.sql`: `audio_assets` (sha256 `hash` PK with hex check, `text`, `source` tts/native, `storage_path`, `bytes`; RLS on; grant select/insert to service_role) + private Storage bucket `audio` (mp3 only, 2 MB). Verified on local Postgres 16 with a stand-in `storage.buckets`.
  - `lib/audio/keys.ts` (pure: `TTS` settings = gpt-4o-mini-tts / cedar / step 1 instructions, `ttsKey`, `nativeKey`, `nativeUrl`, `isSpeakable` ≤ 60 chars with Chinese, `hasSingleReading` polyphone guard), `lib/audio/store.ts` (`findAsset`, `readAsset`, `saveAsset`: Storage upload `upsert` + index row `ignoreDuplicates`), `lib/audio/service.ts` (`getAudio`: cache → native if one reading and the file exists → TTS after `consumeUsage("tts")`; `warmAudio` stops at the cap). `lib/ai.ts` adds `SPEECH_MODEL`.
  - `app/api/audio/route.ts` (GET, 400 bad text, 429 cap, 502 other errors with message; `Cache-Control: private, max-age=604800`; `X-Audio-Source` header). `components/play-button.tsx` (fetches once per text per page visit, one sound at a time, loading/playing/error states, server error as tooltip, `rate` prop for slow playback later). Add Words shows play buttons for each word and example. `saveAction` warms audio for saved words + examples with `after()`.
  - audio-cmn: CC BY-SA (HSK words by Yue Tan), credited in README. Checked from Claude's shell: 名字, 菜单, 茶, 点心 exist; 奶茶, 买单 don't (→ TTS).
  - Checked by Claude: 75 Vitest tests (incl. `service.test.ts` with `MockSpeechModelV4`: native path, cache hit without network, polyphone → TTS, sentence → TTS + cap, cap blocks TTS), `tsc`, `eslint`, `next build` (`/api/audio` dynamic), screenshot of the play buttons with a stubbed route. Not run by Claude: real OpenAI TTS and real Storage upload.

- **Step 5 run + verified (2026-12-01).** Anthony played words on Add Words ("sounds good"). Verified via the connector: 5 migrations; bucket `audio` private, mp3 only, 2 MB; 6 TTS files (169 kB) = 6 objects in the bucket = `tts` usage 6; `audio_assets` RLS on, only `service_role` grants; advisors only the expected INFO lints. All 6 were dim sum dishes (虾饺, 烧卖, 肠粉, 叉烧包, 萝卜糕, 蛋挞), not HSK words, so the native path hasn't run for real yet. The 6 words saved in step 4 have no audio yet; they get it on first play.

## Next action
1. Anthony commits step 5 (`git add -A`, commit, push).
2. **Step 6 (review):** cards + `ts-fsrs` + `gradeCard()` server action + review UI (Space play, S slow, Enter reveal, 1–4 grade, next interval on each grade button), `<Pinyin>` with pitch contours, `listen` and `speak` card directions.

## Open questions
Audio provider after Jan 6, 2027 (OpenAI TTS shutdown) · daily cap values per AI endpoint · licenses for the `audio-cmn` and HSK datasets · final app name.

## How Anthony wants to work
- See "How we work" above: Claude builds, Anthony runs commands and uses the app.
- Short, concrete instructions: exact files and commands.
- Keep the codebase easy to read and maintain; well-known patterns over clever ones.
