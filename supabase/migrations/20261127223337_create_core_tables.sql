-- Step 2: core tables for decks, words and spaced-repetition cards.
--
-- Access model (single user, local-only app; see SPEC D9):
--   * Only our Next.js server talks to the database, using the secret key
--     (Postgres role `service_role`, which bypasses RLS).
--   * RLS is enabled on every table with NO policies, so the public
--     (publishable/anon) key can read nothing even if it leaks.
--   * New tables are not exposed to the Data API automatically any more,
--     so each table gets an explicit grant to `service_role` only.
--
-- Later steps add their own tables in new migrations:
--   step 3 cedict_entries · step 4 ai_usage · step 5 audio_assets · step 9 episodes


-- ---------------------------------------------------------------------------
-- settings: exactly one row of app-wide settings
-- ---------------------------------------------------------------------------
create table public.settings (
  id         smallint primary key default 1 check (id = 1),  -- forces a single row
  level      text not null default 'hsk1-2' check (level in ('hsk1-2', 'hsk3', 'hsk4')),
  tts_voice  text not null default 'cedar',
  updated_at timestamptz not null default now()
);

insert into public.settings (id) values (1);


-- ---------------------------------------------------------------------------
-- decks: groups of words, e.g. "Ordering bubble tea"
-- ---------------------------------------------------------------------------
create table public.decks (
  id         bigint generated always as identity primary key,
  name       text not null unique,
  topic      text,                                   -- the prompt the deck was generated from
  created_at timestamptz not null default now()
);


-- ---------------------------------------------------------------------------
-- words: one saved vocabulary item
-- ---------------------------------------------------------------------------
create table public.words (
  id              bigint generated always as identity primary key,
  deck_id         bigint not null references public.decks (id) on delete cascade,
  hanzi           text not null,
  pinyin          text not null,                      -- tone marks, from CC-CEDICT when verified
  english         text not null,
  example_hanzi   text,
  example_pinyin  text,
  example_english text,
  -- where the word came from and how it was checked (SPEC 8.2)
  source          text not null check (source in ('ai_verified', 'ai_corrected', 'ai_phrase', 'hsk', 'extension')),
  cedict_id       bigint,                             -- foreign key added in step 3 with cedict_entries
  created_at      timestamptz not null default now(),
  unique (hanzi, pinyin)                              -- no duplicate words across decks
);

create index words_deck_id_idx on public.words (deck_id);  -- Postgres doesn't index FKs for us


-- ---------------------------------------------------------------------------
-- cards: what gets scheduled. Each word has two cards, one per direction:
--   listen = hear the audio, recall the meaning
--   speak  = see the English, say it aloud
-- FSRS columns mirror ts-fsrs's `Card` type so rows convert 1:1.
-- ---------------------------------------------------------------------------
create table public.cards (
  id             bigint generated always as identity primary key,
  word_id        bigint not null references public.words (id) on delete cascade,
  direction      text not null check (direction in ('listen', 'speak')),
  due            timestamptz not null default now(),
  stability      double precision not null default 0,
  difficulty     double precision not null default 0,
  scheduled_days integer not null default 0,
  learning_steps integer not null default 0,
  reps           integer not null default 0,
  lapses         integer not null default 0,
  state          smallint not null default 0 check (state between 0 and 3),  -- ts-fsrs State: 0 New, 1 Learning, 2 Review, 3 Relearning
  last_review    timestamptz,
  created_at     timestamptz not null default now(),
  unique (word_id, direction)                         -- also serves as the index on word_id
);

create index cards_due_idx on public.cards (due);   -- "what's due now?" is the main query


-- ---------------------------------------------------------------------------
-- review_logs: one row per grade, for stats and future FSRS tuning
-- ---------------------------------------------------------------------------
create table public.review_logs (
  id             bigint generated always as identity primary key,
  card_id        bigint not null references public.cards (id) on delete cascade,
  rating         smallint not null check (rating between 1 and 4),          -- 1 Again, 2 Hard, 3 Good, 4 Easy
  state          smallint not null check (state between 0 and 3),           -- card state before this review
  due            timestamptz not null,                                      -- when the card was due
  stability      double precision not null,
  difficulty     double precision not null,
  scheduled_days integer not null,
  learning_steps integer not null,
  reviewed_at    timestamptz not null default now()
);

create index review_logs_card_id_idx on public.review_logs (card_id);


-- ---------------------------------------------------------------------------
-- Security: RLS on, no policies; only the server's secret key gets access
-- ---------------------------------------------------------------------------
alter table public.settings    enable row level security;
alter table public.decks       enable row level security;
alter table public.words       enable row level security;
alter table public.cards       enable row level security;
alter table public.review_logs enable row level security;

grant select, update                 on public.settings    to service_role;  -- the single row is never added or removed
grant select, insert, update, delete on public.decks       to service_role;
grant select, insert, update, delete on public.words       to service_role;
grant select, insert, update, delete on public.cards       to service_role;
grant select, insert, update, delete on public.review_logs to service_role;
