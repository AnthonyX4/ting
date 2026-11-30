-- Only our server (service_role) should have privileges on app tables.
-- RLS already blocks every row for anon/authenticated; this removes the privileges too.
revoke all on table public.settings, public.decks, public.words, public.cards, public.review_logs
  from anon, authenticated;

-- Stop future tables in public from granting them automatically.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;