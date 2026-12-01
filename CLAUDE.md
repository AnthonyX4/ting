# Tīng: notes for Claude

Mandarin-by-ear vocabulary app for Anthony's personal use. Single user, runs locally with `npm run dev`.
Keep the code readable and maintainable; well-known patterns over clever ones.
Read `docs/HANDOFF.md` first (status, roadmap, how we work), then `docs/SPEC.md` for detail.

@AGENTS.md

## Commands (run on Windows, in the repo root)
- `npm run dev` · `npm run build` · `npm run lint` · `npm run typecheck` · `npm test` (Vitest, `npm run test:watch` while coding)
- Load or refresh the dictionary: `npm run db:import-cedict` (safe to re-run); smoke test against the real database: `npm run dict:try`
- `npx next typegen` once in a fresh clone (generates `LayoutProps` / `PageProps` types)
- New migration: `npx supabase migration new <name>` (never hand-name migration files)
- Apply migrations to the hosted project: `npm run db:push` (= `supabase db push --remote`; CLI v3 targets local by default)
- Run `npm install` on Windows, not from a Linux shell (native binaries differ)

## Architecture rules
- **Keys stay on the server.** `SUPABASE_SECRET_KEY` and `OPENAI_API_KEY` are read only in server code via `lib/`; never add a `NEXT_PUBLIC_` prefix. Server-only modules start with `import "server-only"`.
- **One Supabase client:** `getSupabase()` in `lib/supabase/server.ts` (secret key = `service_role`, bypasses RLS).
- **Thin pages and route handlers; logic in `lib/` services** that can be tested without HTTP.
- **Every new table:** created in a migration, `enable row level security` with no policies, plus an explicit `grant … to service_role`; never grant to `anon`/`authenticated`. (This project had Supabase's old default of granting those roles on new tables; migration `revoke_public_role_grants` removed it. Verify grants after each new table.) Note: Supabase's default privileges give `service_role` ALL privileges on new tables anyway, so the explicit grant documents intent rather than limiting anything; the security boundary is the secret key staying on the server. Index every foreign key column.
- **Cache Components is on** (Next.js 16.4). Request-time data (database reads) goes in an async server component that calls `await connection()` and is wrapped in `<Suspense>` by its parent.
- **All model calls go through the Vercel AI SDK** (`ai` + `@ai-sdk/openai`, `@ai-sdk/google` for TTS); models are defined once in `lib/ai.ts`, structured output uses `generateText` + `Output.object` (AI SDK v7), and every AI call first calls `consumeUsage()` from `lib/usage.ts`. Our own UI calls the server through server actions (`app/*/actions.ts`); route handlers only for outside callers. TTS: Google `gemini-3.8-flash-tts` by default (voices Kore/Charon, WAV, needs the paid tier); `TTS_PROVIDER=openai` = `gpt-4o-mini-tts` (cedar/marin, shuts down Jan 6, 2027); configured in `TTS_PROVIDERS` in `lib/audio/keys.ts` (SPEC D12, D22). Code asks for a voice role (`main`, or `second` for episode speaker B), never a voice name. Episode "Play all" is one two-speaker request (`getDialogueAudio`, SPEC D24).
- **Review scheduling** goes through `lib/review` (`ts-fsrs` 5.x; queue rules in `select.ts`); never compute intervals by hand.
- **The LLM proposes, the dictionary decides:** pinyin comes from CC-CEDICT, never from the model alone. Grounding lives in `lib/dictionary` (pure `grounding.ts` + `pinyin.ts`, database access only in `lookup.ts`); compare pinyin only through `toCanonical()`.
- **Pure logic gets unit tests** (`*.test.ts` next to the file, Vitest); modules with `import "server-only"` stay thin so they don't need them. Scripts that need the app's server modules run with `tsx --conditions=react-server` (see `package.json`).
- **Audio is generated once and cached** by a hash of model + voice + instructions + text: always go through `getAudio()` in `lib/audio/service.ts` (browser: `<PlayButton text voice?>` → `GET /api/audio?text=&voice=second`). Native audio-cmn recordings only for words with one CC-CEDICT reading.

## Styling
- Design tokens from the prototype live in `app/globals.css` (`:root` values, mapped to Tailwind with `@theme`): use `bg-surface`, `text-muted`, `border-line`, `text-accent`, tone colours `text-t1`…`text-t5`, fonts `font-display` / `font-zh`.
- Match `docs/prototype/ting-prototype.html` for look and layout.

## Working with Anthony
- **Personal tool, not a learning or resume project (since 2026-11-30).** Build each step end to end, test it, verify database changes through the Supabase connector, then give a short summary plus the exact Windows commands Anthony must run (npm install, `db:push`, imports, anything calling OpenAI or mdbg.net).
- Ask him only about product choices (what the app does or how it looks), not implementation details. No primers, design questions, walkthroughs or explain-backs unless he asks.
- `sandbox/` and `experiments/` are throwaway (steps 0–1); not part of the app.
