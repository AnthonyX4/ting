-- Step 3: the CC-CEDICT dictionary, our ground truth for pinyin (SPEC 8.2).
--
-- Loaded by `npm run db:import-cedict` (scripts/import-cedict.ts), not by this
-- migration: the data is a 124k-line download, the schema is code.
--
-- Re-importing a newer CC-CEDICT is safe: the script upserts on the natural key
-- (simplified, traditional, pinyin), so existing rows keep their ids and the
-- words.cedict_id links below stay valid.


-- ---------------------------------------------------------------------------
-- cedict_entries: one dictionary line, e.g.
--   漢字 汉字 [han4 zi4] /Chinese character/CL:個|个/
-- ---------------------------------------------------------------------------
create table public.cedict_entries (
  id          bigint generated always as identity primary key,
  simplified  text   not null,
  traditional text   not null,
  pinyin      text   not null,   -- exactly as CC-CEDICT writes it: numbered, spaced, case kept ('Bei3 jing1')
  definitions text[] not null,   -- the /…/ parts, in order
  -- Natural key: CC-CEDICT has no ids of its own, and one character can have
  -- several entries (好 hao3 / hao4). simplified comes first so this unique
  -- index also serves lookups by simplified, our main query.
  unique (simplified, traditional, pinyin)
);


-- ---------------------------------------------------------------------------
-- words.cedict_id: the foreign key step 2 left for this step.
-- set null (not cascade): a word keeps its own pinyin and English, so losing
-- the link to a dictionary entry must never delete a word or its cards.
-- ---------------------------------------------------------------------------
alter table public.words
  add constraint words_cedict_id_fkey
  foreign key (cedict_id) references public.cedict_entries (id) on delete set null;

create index words_cedict_id_idx on public.words (cedict_id);  -- Postgres doesn't index FKs for us


-- ---------------------------------------------------------------------------
-- Security: same pattern as every table. RLS on with no policies; anon and
-- authenticated get nothing (migration revoke_public_role_grants changed the
-- default). service_role already gets full access from Supabase's default
-- privileges; this grant documents what the table is used for:
-- the app reads, the import script inserts and updates.
-- ---------------------------------------------------------------------------
alter table public.cedict_entries enable row level security;

grant select, insert, update on public.cedict_entries to service_role;
