# Tīng (听)

Learn Mandarin vocabulary by ear: English words in, verified Mandarin words with audio out, reviewed with spaced repetition.
Work in progress. See `docs/SPEC.md` for the plan.

## Setup
1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in the Supabase URL and secret key.
3. Apply the database migrations: `npx supabase login`, `npx supabase link --project-ref <your-project-ref>`, then `npm run db:push`.
4. Load the CC-CEDICT dictionary: `npm run db:import-cedict` (downloads about 4 MB, upserts about 125k rows; safe to re-run).
5. `npm run dev` and open http://localhost:3000

## Data
Dictionary data: [CC-CEDICT](https://cc-cedict.org/wiki/), published by MDBG under the Creative Commons Attribution-ShareAlike 4.0 licence.

Native-speaker word recordings: [audio-cmn](https://github.com/hugolpz/audio-cmn) (HSK words recorded by Yue Tan; project by Hugo Lopez), CC BY-SA. Other audio is generated with OpenAI `gpt-4o-mini-tts`.
