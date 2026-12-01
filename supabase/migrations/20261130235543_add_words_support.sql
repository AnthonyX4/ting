-- Step 4: what "Add words" needs from the database.
--   1. ai_usage + consume_ai_usage(): daily caps on AI calls (SPEC D10).
--   2. A trigger that gives every new word its two cards (listen + speak),
--      so a word can never exist without cards, whoever inserts it.


-- ---------------------------------------------------------------------------
-- ai_usage: one counter per (day, endpoint). Doubles as a usage log.
-- ---------------------------------------------------------------------------
create table public.ai_usage (
  day      date    not null,                -- the app's local day (passed in by lib/usage.ts)
  endpoint text    not null check (endpoint in ('generate', 'tutor', 'tts', 'episode')),
  count    integer not null default 0 check (count >= 0),
  primary key (day, endpoint)
);

alter table public.ai_usage enable row level security;
grant select, insert, update on public.ai_usage to service_role;

-- Count one call, but only while under the limit. Returns the new count, or
-- NULL when today's limit is already reached (the WHERE on the conflict update
-- stops the increment, so no row is returned). One statement, so two calls at
-- the same moment can't both slip past the limit.
create function public.consume_ai_usage(p_day date, p_endpoint text, p_limit integer)
returns integer
language sql
set search_path = ''
as $$
  insert into public.ai_usage as u (day, endpoint, count)
  values (p_day, p_endpoint, 1)
  on conflict (day, endpoint) do update
    set count = u.count + 1
    where u.count < p_limit
  returning u.count;
$$;

-- Functions are executable by PUBLIC by default; only our server may call this.
revoke execute on function public.consume_ai_usage(date, text, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_usage(date, text, integer) to service_role;


-- ---------------------------------------------------------------------------
-- Every word gets two cards: listen (hear → meaning) and speak (English → say it).
-- ---------------------------------------------------------------------------
create function public.create_cards_for_word()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.cards (word_id, direction)
  values (new.id, 'listen'), (new.id, 'speak');
  return new;
end;
$$;

revoke execute on function public.create_cards_for_word() from public, anon, authenticated;

create trigger words_create_cards
  after insert on public.words
  for each row execute function public.create_cards_for_word();
