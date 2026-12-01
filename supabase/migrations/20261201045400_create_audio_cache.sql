-- Step 5: audio, generated (or downloaded) once and cached forever (SPEC D7).
--
--   audio_assets  the index: which text has audio, from where, at which Storage path
--   Storage bucket "audio"  the mp3 files themselves (private; only the server reads them)
--
-- The key is a sha256 hash (lib/audio/keys.ts):
--   TTS     sha256("tts|<model>|<voice>|<instructions>|<text>")  so changing the voice makes new audio
--   native  sha256("native|audio-cmn|<text>")                     a native-speaker recording


create table public.audio_assets (
  hash         text        primary key check (hash ~ '^[0-9a-f]{64}$'),
  text         text        not null,                                 -- what is spoken, e.g. 奶茶 or a sentence
  source       text        not null check (source in ('tts', 'native')),
  storage_path text        not null,                                 -- object path in the "audio" bucket
  bytes        integer     not null check (bytes > 0),
  created_at   timestamptz not null default now()
);

alter table public.audio_assets enable row level security;
grant select, insert on public.audio_assets to service_role;


-- Private bucket: no public URLs. The app streams files through GET /api/audio.
-- service_role (our server) bypasses Storage's RLS, so no policies are needed.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('audio', 'audio', false, 2097152, array['audio/mpeg']);  -- 2 MB per file is plenty for a word or sentence
