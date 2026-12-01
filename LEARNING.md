# Learning log

> **Archived (2026-11-30).** The learning loop ended after step 2; Tīng is now a personal tool (SPEC D14). Kept for reference only.

Interview-style explanations, written after each build step.

## Step 0: Next.js basics (2026-11-26)

**When to use each piece.** A server component displays data: it runs on the server, so it can read straight from the database and send finished HTML. A client component (`"use client"`) handles interactivity in the browser, meaning state, event handlers and browser APIs. A server action updates data when the change comes from our own UI (like a form submit), while a route handler is a URL for callers that aren't our UI (curl, the Chrome extension, streaming, audio), for reading or writing.

**Why `revalidatePath` exists.** Next.js can keep a page's rendered result and reuse it. So after a write (in a server action or route handler), you call `revalidatePath` to invalidate the stored render for that route, and the server component re-runs and shows the new data.

## Step 1: TTS tone test (2026-11-26)

**Why test first.** We tested OpenAI's voices against native-speaker recordings before building the app around them, to check that Chinese words, and especially their tones, are pronounced correctly. Finding out now cost a 15-minute experiment instead of rebuilding the audio pipeline later. Result: `cedar` sounded best.

**Where the key lives.** The OpenAI key lives in `.env.local`, so it isn't committed to the repo or revealed. The browser only talks to our server, because the server holds the OpenAI key and generates the audio files with the model. Otherwise we'd make requests to the model from the browser, with the OpenAI key exposed.

## Step 2: Repo + database (2026-11-30)

**Why migrations.** Database changes go in migration files instead of being clicked together in the Supabase dashboard, so the schema has a commit history alongside the code and any database can be rebuilt from the repo. Migrations only go forward: to undo or fix something, you add a new migration. Our grants fix went in a new migration because `supabase db push` runs only the files not yet recorded in its history table (timestamps set the order), so an edited old file would never run again.

**Why only the server talks to Supabase.** The app's logic (AI calls, dictionary checks, limits) runs on the server, which is the only place that holds the secret key and so gets `service_role` access. Only the server holds the secret key because that prevents users from bypassing RLS from the browser: with a `NEXT_PUBLIC_` prefix, Next.js would copy the key into the browser's JavaScript, where anyone could take it.
