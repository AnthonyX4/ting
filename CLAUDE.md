# Tīng: notes for Claude

Mandarin-by-ear vocabulary app. Single user, runs locally with `npm run dev`. Resume project:
the code must stay readable and every choice explainable in an interview.
Read `docs/HANDOFF.md` first (status, roadmap, learning loop), then `docs/SPEC.md` for detail.

@AGENTS.md

## Commands (run on Windows, in the repo root)
- `npm run dev` · `npm run build` · `npm run lint` · `npm run typecheck`
- `npx next typegen` once in a fresh clone (generates `LayoutProps` / `PageProps` types)
- New migration: `npx supabase migration new <name>` (never hand-name migration files)
- Apply migrations to the hosted project: `npm run db:push` (= `supabase db push --remote`; CLI v3 targets local by default)
- Run `npm install` on Windows, not from a Linux shell (native binaries differ)

## Architecture rules
- **Keys stay on the server.** `SUPABASE_SECRET_KEY` and `OPENAI_API_KEY` are read only in server code via `lib/`; never add a `NEXT_PUBLIC_` prefix. Server-only modules start with `import "server-only"`.
- **One Supabase client:** `getSupabase()` in `lib/supabase/server.ts` (secret key = `service_role`, bypasses RLS).
- **Thin pages and route handlers; logic in `lib/` services** that can be tested without HTTP.
- **Every new table:** created in a migration, `enable row level security` with no policies, plus an explicit `grant … to service_role`; never grant to `anon`/`authenticated`. (This project had Supabase's old default of granting those roles on new tables; migration `revoke_public_role_grants` removed it. Verify grants after each new table.) Index every foreign key column.
- **Cache Components is on** (Next.js 16.4). Request-time data (database reads) goes in an async server component that calls `await connection()` and is wrapped in `<Suspense>` by its parent.
- **All model calls go through the Vercel AI SDK** (`ai` + `@ai-sdk/openai`). TTS voice: `cedar` on `gpt-4o-mini-tts` (shuts down Jan 6, 2027; see SPEC D12).
- **The LLM proposes, the dictionary decides:** pinyin comes from CC-CEDICT, never from the model alone.
- **Audio is generated once and cached** by a hash of model + voice + instructions + text.

## Styling
- Design tokens from the prototype live in `app/globals.css` (`:root` values, mapped to Tailwind with `@theme`): use `bg-surface`, `text-muted`, `border-line`, `text-accent`, tone colours `text-t1`…`text-t5`, fonts `font-display` / `font-zh`.
- Match `docs/prototype/ting-prototype.html` for look and layout.

## Working with Anthony
- Follow the learning loop in `docs/HANDOFF.md`: primer → Anthony designs → Claude builds → walkthrough → explain-back in `LEARNING.md`.
- Explain new concepts by mapping them to what he knows (React, FastAPI, Postgres, ECE coursework). Short, concrete instructions.
- `sandbox/` and `experiments/` are throwaway (steps 0–1); not part of the app.
