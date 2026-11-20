# Handoff: Tīng (Mandarin-by-ear app)

> Last session: 2026-11-19 (planning + learning plan + local-only revision). Read this first, then `docs/SPEC.md` for full detail.
> Project folder: `C:\2026 Projects\language-learning-app` (contains only `docs/` so far: no code yet).

## What the project is (one paragraph)
A desktop-first, **single-user, local-only** Next.js web app for learning Mandarin vocabulary **by ear**, for a learner who can't read characters. Type an English topic or word list → the LLM suggests Mandarin words as structured JSON → each word is **checked against CC-CEDICT** (the dictionary's pinyin wins) → audio is generated once and cached → you review with audio-first flashcards scheduled by **FSRS**, with an **AI tutor panel** beside each card. Week 2 adds a **daily listening episode** built from due words. It's a resume project to show LLM integration patterns, so the code must stay readable and explainable.

## Decided
- **Scope v1:** Add words (generate + verify) · listening review (Hear → meaning / English → say it, keyboard-driven) · tutor panel · word bank · (week 2) listening episode. Chrome extension, voice roleplay and pronunciation checks are **stretch goals**.
- **Out of scope:** reading/writing characters, PDF/OCR, live show translation, mobile, **user accounts/sign-in, public deployment**.
- **Stack:** Next.js (App Router, TypeScript) · Supabase cloud free tier (**Postgres + Storage only**, reached from server code; Auth not used) · OpenAI through the **Vercel AI SDK** (`gpt-6-luna` for text, `gpt-4o-mini-tts` for audio) · CC-CEDICT · `pinyin-pro` · `ts-fsrs` · Zod · Tailwind · Vitest/Playwright.
- **Local-only, no sign-in (D9).** Single user, run with `npm run dev`. No `user_id` columns, no RLS policies. Auth is already on the resume (JWT in Raptors Pick'em and the sneaker store). Shown to recruiters via README + demo video.
- **No Redis (D10).** Daily AI caps use a Postgres counter (`ai_usage` table, atomic upsert) behind `lib/usage`, plus the OpenAI dashboard spending limit as the hard backstop. Redis is better learned in Raptors Pick'em (leaderboard sorted sets, chat pub/sub).
- **No FastAPI / Python backend (D11).** Route handlers + server actions + `lib/` services replace it. A small Python service is only considered later if a stretch goal needs a Python-only model (e.g. local Whisper/VAD).
- **Budget:** $10 of OpenAI credit already bought. Set a monthly spending limit; keys stay server-side only.
- **Principles:** the LLM proposes, the dictionary decides · generate audio once and cache it by content hash · thin route handlers, logic in `lib/` services · storage hidden behind service interfaces so implementations can be swapped.
- Full decisions log (D1–D11): SPEC.md §11.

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

## Learning approach (agreed 2026-11-19)
**Just-in-time learning inside the real app**, not "learn every technology first" and not "build first, explain later". Each new technology is introduced at the step that first needs it.

**Loop for every step:**
1. **Primer (5–10 min):** the concept, mapped to what Anthony knows (FastAPI, React, Postgres, Pydantic, ECE coursework).
2. **Anthony designs first:** he sketches the approach (tables, endpoint, data flow) before any code; Claude points out gaps.
3. **Claude builds:** small, readable commits.
4. **Walkthrough + one hands-on change:** Claude explains the code, then Anthony makes one small change himself (add a field, tweak a limit, write a test).
5. **Explain-back:** Anthony writes 2–3 interview-style sentences ("why this tool, what it does here") in `LEARNING.md` at the repo root. If he can't, revisit before moving on.

Throwaway experiments only where they settle something: step 0 (Next.js foundations) and step 1 (TTS tone test).

## Build roadmap (in order: finishing step 10 = v1 complete)

| # | Step | Builds | New technology learned |
|---|---|---|---|
| 0 | Next.js toy page *(throwaway)* | One page with a server component, a client component, a route handler and a server action | Next.js App Router, server vs client components, TypeScript basics |
| 1 | TTS tone test *(experiment)* | Generate ~12 words with `gpt-4o-mini-tts`, compare with `hugolpz/audio-cmn`; decide main voice vs fallback | OpenAI API, `.env.local`, keys server-side |
| 2 | Repo + database | Next.js + Tailwind scaffold; prototype CSS variables, fonts and 3-column layout; Supabase migration from SPEC §7 (no `user_id`, no RLS policies); server-only Supabase client; write `CLAUDE.md` | Supabase, SQL migrations, server-only secrets |
| 3 | Dictionary service | CC-CEDICT import into Postgres; lookup + pinyin normalization in `lib/dictionary` with unit tests | `pinyin-pro`, pure TS services, Vitest |
| 4 | Generate + save words | `POST /api/words/generate` (structured output + grounding), `POST /api/words`, Add Words UI; `lib/usage` daily caps (returns 429) | Vercel AI SDK `generateObject`, Zod, Postgres upsert counter |
| 5 | Audio | `GET /api/audio/[id]`: native recording or TTS → Storage, cached by hash; `<PlayButton>` | Supabase Storage, content-hash caching |
| 6 | Review | Cards + `gradeCard()` server action + review UI with keyboard shortcuts, `<Pinyin>` tone colours/contours | `ts-fsrs`, server actions, React keyboard handling |
| 7 | Word bank | Table with status/next review; search by English or pinyin (with/without tones) | Data fetching in server components, Postgres search |
| — | **End of week 1** | **A working app Anthony can use daily** | |
| 8 | AI tutor | `POST /api/tutor` streaming, context = card + dictionary entry + known words; "say" blocks | AI SDK `streamText`, building context for the LLM (small RAG) |
| 9 | Daily listening episode | `POST /api/episodes`: due words → dialogue + quiz (structured output) → TTS per line → stored once per day | Nested Zod schemas, jsonb columns, reusing services |
| 10 | Ship | Polish, Playwright happy-path test, README (setup steps, screenshots, architecture diagram), 60–90 s demo video | Playwright, writing a project README |

Stretch after v1: Chrome extension (reuses `POST /api/words`) · voice roleplay · pronunciation check.

## Next action
Start **step 0**: primer on the App Router, then the toy page.

## Open questions
Voice quality (step 1) · which OpenAI voice and prompt · Supabase cloud free tier (leaning) vs local Supabase CLI + Docker · daily cap values per AI endpoint · licenses for the `audio-cmn` and HSK datasets · final app name.

## How Anthony wants to work
- Claude writes most of the code, **but not at the expense of learning**: follow the learning approach above, explain the architecture and the reasoning before implementing, and relate new concepts to things he already knows (React, FastAPI, Postgres, ECE coursework).
- Keep the codebase easy to read; prefer well-known patterns that can be defended in an interview.
- New to Next.js, TypeScript-heavy backends and Supabase; all are learning goals of this project. (Redis is a learning goal too, but for Raptors Pick'em, not this project.)
