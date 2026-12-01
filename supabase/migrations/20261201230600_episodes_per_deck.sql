-- Episodes per deck (SPEC D23): the Listening page picks a deck, and each deck
-- gets its own episode per day. "Write a new episode" replaces that deck's one.

alter table public.episodes
  add column deck_id bigint references public.decks (id) on delete cascade; -- null: the step 9 episode (all decks)

create index episodes_deck_id_idx on public.episodes (deck_id);

-- One per deck per day (was one per day). NULLS NOT DISTINCT keeps the old all-decks row unique too.
alter table public.episodes drop constraint episodes_day_key;
alter table public.episodes add constraint episodes_day_deck_key unique nulls not distinct (day, deck_id);

-- The focus-word kind "recent" is now called "studied" (a deck word you've studied that isn't due).
update public.episodes
set words = (
  select jsonb_agg(case when w ->> 'kind' = 'recent' then jsonb_set(w, '{kind}', '"studied"') else w end)
  from jsonb_array_elements(words) as w
);
