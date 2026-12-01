-- Step 9: the daily listening episode (SPEC 4.5, 8.4).
-- One row per local day; making a new episode the same day replaces it (upsert on day).
-- The focus words are stored as a snapshot (jsonb), so an episode still reads
-- correctly after a word is edited or deleted: it's a record of that day.

create table public.episodes (
  id         bigint generated always as identity primary key,
  day        date not null unique,
  title      text not null,
  speakers   jsonb not null check (jsonb_typeof(speakers) = 'object'), -- { "A": "Waiter", "B": "You" }
  words      jsonb not null check (jsonb_typeof(words) = 'array'),    -- [{ id, hanzi, pinyin, english, kind }]
  lines      jsonb not null check (jsonb_typeof(lines) = 'array'),    -- [{ speaker, hanzi, pinyin, english, wordIds }]
  quiz       jsonb not null check (jsonb_typeof(quiz) = 'array'),     -- [{ question, options, answerIndex }]
  created_at timestamptz not null default now()
);

alter table public.episodes enable row level security;

grant select, insert, update on public.episodes to service_role; -- old days are kept, not deleted
