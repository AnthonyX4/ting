-- Whole-dialogue audio for listening episodes (SPEC D24): one WAV file for 6–10 lines
-- is about 1–2 MB (24 kHz, 16-bit mono is ~48 kB a second), right at the old 2 MB limit.
update storage.buckets
set file_size_limit = 10 * 1024 * 1024 -- 10 MB
where id = 'audio';
