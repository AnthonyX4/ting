-- Step 10: Google's Gemini TTS returns WAV, not MP3 (SPEC D22), so the audio
-- bucket accepts both. Files are named <hash>.mp3 or <hash>.wav; the app reads
-- the type from the extension. A sentence in WAV is a few hundred kB, well under 2 MB.
update storage.buckets
set allowed_mime_types = array['audio/mpeg', 'audio/wav']
where id = 'audio';
