# Tīng (听)

Learn Mandarin vocabulary by ear: English words in, verified Mandarin words with audio out, reviewed with spaced repetition.
A personal, single-user app that runs on your own machine. The plan and every design decision are in `docs/SPEC.md`; the build history is in `docs/HANDOFF.md`.

## What it does
- **Add words:** describe a topic or paste English words; the LLM suggests Mandarin words with an example sentence each, and every word is checked against the CC-CEDICT dictionary (the dictionary's pinyin wins).
- **Review:** audio-first flashcards scheduled by FSRS. Each word has two cards: hear it → meaning, and English → say it. Keyboard: Space play, S slow, Enter reveal, 1–4 grade.
- **Tutor:** a chat panel beside the card (after you reveal it) that knows the word, its dictionary entry and the words you've studied. Mandarin in replies is playable, with dictionary pinyin.
- **Word bank:** every word grouped by deck, searchable by English, pinyin (with or without tones) or characters; rename or delete decks and words.
- **Listening:** a short dialogue set in one of your decks (by default the one with the most words due), in two voices, with a 3-question quiz.

## Setup (Windows)
Needs Node.js 22.12 or later, a free [Supabase](https://supabase.com) project, an [OpenAI API key](https://platform.openai.com/api-keys) (words, tutor, episodes) and a [Google AI Studio key](https://aistudio.google.com/apikey) on the paid tier (audio; prepay $10 of credit).

1. `npm install`
2. `npx next typegen` (generates the `PageProps` / `LayoutProps` types; once per fresh clone)
3. Copy `.env.example` to `.env.local` and fill in the Supabase URL, the Supabase secret key, the OpenAI key and the Google key.
4. Apply the database migrations: `npx supabase login`, `npx supabase link --project-ref <your-project-ref>`, then `npm run db:push`.
5. Load the CC-CEDICT dictionary: `npm run db:import-cedict` (downloads about 4 MB, upserts about 125k rows; safe to re-run).
6. `npm run dev` and open http://localhost:3000

## Everyday commands
| Command | What it does |
|---|---|
| `npm run dev` | Run the app at http://localhost:3000 |
| `npm test` | Unit tests (Vitest); no network or database needed |
| `npm run lint` · `npm run typecheck` | ESLint · TypeScript check |
| `npm run db:push` | Apply new migrations in `supabase/migrations/` to the Supabase project |
| `npm run dict:try` | Try the dictionary check on a few sample words |

## Text-to-speech provider
Audio comes from Google's Gemini TTS (`gemini-3.8-flash-tts`, voice Kore; Charon for the second speaker in episodes), chosen over OpenAI's `gpt-4o-mini-tts` (shuts down **Jan 6, 2027**) in a tone test: `experiments/tts-tone-test`.

- `TTS_PROVIDER=openai` in `.env.local` switches back (until that date); restart `npm run dev` after changing it.
- Google's free tier allows only 10 clips a day, so the key's project needs billing (prepaid credit works). The paid tier still has a per-minute limit; a clip that hits it is simply made the first time you press play.
- Audio is generated once and cached in Supabase Storage, so switching only changes the voice of words and sentences that have no audio yet.

## Costs and limits
Daily caps in `lib/usage.ts` guard against bugs (not a billing system): 50 word generations, 200 tutor messages, 500 TTS clips and 10 listening episodes per day; they reset at local midnight. Typical daily use costs a few cents. Set a monthly spending limit in the OpenAI dashboard as the real backstop.

## Troubleshooting
- **"Database not connected" or 401 errors:** check `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in `.env.local`, then restart `npm run dev`.
- **Words are all "dropped" in Add words:** the dictionary isn't loaded; run `npm run db:import-cedict`.
- **A play button shows "!":** hover it for the server's message (for example the daily TTS cap, or a missing API key).
- **`PageProps` / `LayoutProps` type errors:** run `npx next typegen`.
- **`npm install` errors about native binaries:** run it from Windows, not from WSL or another Linux shell.

## Data
Dictionary data: [CC-CEDICT](https://cc-cedict.org/wiki/), published by MDBG under the Creative Commons Attribution-ShareAlike 4.0 licence.

Native-speaker word recordings: [audio-cmn](https://github.com/hugolpz/audio-cmn) (HSK words recorded by Yue Tan; project by Hugo Lopez), CC BY-SA. Other audio is generated with Google Gemini TTS (earlier clips with OpenAI `gpt-4o-mini-tts`).
