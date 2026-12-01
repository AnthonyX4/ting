// TTS tone test: do the AI voices get Mandarin tones right?
//   Round 1 (step 1, Nov 2026): OpenAI gpt-4o-mini-tts, voices marin and cedar → cedar picked.
//   Round 2 (step 10, Dec 2026): gpt-4o-mini-tts shuts down Jan 6, 2027, so compare
//   Google Gemini TTS (voices Kore and Charon) against cedar before switching.
//
// What it does:
//   1. Downloads a native-speaker recording of each word (audio-cmn, free).
//   2. Asks each provider to say each word or sentence (a fraction of a cent each).
//   3. Writes compare.html so you can play them side by side.
//
// Run from this folder, on Windows:
//   npm install
//   copy .env.example .env.local   (then paste your keys into .env.local)
//   npm run generate
//   open compare.html in your browser
//
// Running it again only fetches what's missing, so it never pays twice for the
// same file. A provider whose key is missing is skipped (its column shows "not run").
// Google's free tier allows only 3 TTS requests a minute and 10 a day: the script waits
// out the per-minute limit and stops at the daily one. Billing on (paid tier) removes both.

import { access, mkdir, writeFile } from "node:fs/promises";
import { generateSpeech } from "ai";
import { google } from "@ai-sdk/google";
import { openai } from "@ai-sdk/openai";
import { WORDS } from "./words.mjs";

// Same instructions as the app (lib/audio/keys.ts), so this tests what the app would do.
const INSTRUCTIONS =
  "Speak Standard Mandarin Chinese (Putonghua) like a native speaker recording a dictionary entry. " +
  "Say only the given text, clearly and slightly slowly, with careful, accurate tones.";

const GOOGLE_MODEL = "gemini-3.8-flash-tts";
const GOOGLE_LANGUAGE = "cmn-CN"; // Mandarin (China); retried without it if Google rejects the code

const VOICES = [
  { id: "marin", label: "OpenAI marin", provider: "openai", voice: "marin", ext: "mp3" },
  { id: "cedar", label: "OpenAI cedar (app today)", provider: "openai", voice: "cedar", ext: "mp3" },
  { id: "gemini-kore", label: "Gemini Kore", provider: "google", voice: "Kore", ext: "wav" },
  { id: "gemini-charon", label: "Gemini Charon", provider: "google", voice: "Charon", ext: "wav" },
];

const KEYS = { openai: "OPENAI_API_KEY", google: "GOOGLE_GENERATIVE_AI_API_KEY" };

const OUT_DIR = "out";
const NATIVE_BASE_URL = "https://raw.githubusercontent.com/hugolpz/audio-cmn/master/64k/hsk/";

async function fileExists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

// Native recording for one word. Returns the file path, or null if none exists.
async function getNativeAudio(word) {
  const path = `${OUT_DIR}/${word.id}-native.mp3`;
  if (word.native === false) return null;
  if (await fileExists(path)) return path;

  const url = NATIVE_BASE_URL + encodeURIComponent(`cmn-${word.hanzi}.mp3`);
  try {
    const response = await fetch(url);
    if (!response.ok) {
      console.warn(`  native ${word.hanzi}: not found (${response.status})`);
      return null;
    }
    await writeFile(path, Buffer.from(await response.arrayBuffer()));
    console.log(`  native ${word.hanzi}: downloaded`);
    return path;
  } catch (error) {
    console.error(`  native ${word.hanzi}: download failed: ${error.message}`);
    return null;
  }
}

let googleLanguage = GOOGLE_LANGUAGE;
let googleStoppedFor = null; // set when the daily quota is used up: skip Google for the rest of the run

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The AI SDK wraps the last API error in a RetryError; this gets the real one.
function apiError(error) {
  return error?.lastError ?? error;
}

async function speak(word, v) {
  if (v.provider === "openai") {
    return generateSpeech({ model: openai.speech("gpt-4o-mini-tts"), text: word.hanzi, voice: v.voice, instructions: INSTRUCTIONS });
  }
  const request = { model: google.speech(GOOGLE_MODEL), text: word.hanzi, voice: v.voice, instructions: INSTRUCTIONS, outputFormat: "wav", maxRetries: 0 };

  for (let attempt = 1; ; attempt++) {
    try {
      return await generateSpeech(googleLanguage ? { ...request, language: googleLanguage } : request);
    } catch (error) {
      const { statusCode, message = "" } = apiError(error);
      if (statusCode === 429 && /per day/i.test(message)) {
        googleStoppedFor = "the daily Gemini quota is used up (free tier: 10 requests a day)";
        throw error;
      }
      if (statusCode === 429 && attempt <= 3) {
        // Per-minute limit (free tier: 3 a minute): wait as long as Google asks, then try again.
        const seconds = Number(message.match(/retry in ([\d.]+)s/)?.[1] ?? 30);
        console.log(`  (rate limit: waiting ${Math.ceil(seconds)} s)`);
        await sleep((seconds + 1) * 1000);
        continue;
      }
      if (statusCode === 400 && googleLanguage && /language/i.test(message)) {
        console.warn(`  Google rejected language "${googleLanguage}" (${message}); trying without it`);
        googleLanguage = null; // let Gemini detect the language from here on
        continue;
      }
      throw error;
    }
  }
}

// AI recording for one word in one voice. Returns the file path, "skipped", or null on error.
async function getTtsAudio(word, v) {
  const path = `${OUT_DIR}/${word.id}-${v.id}.${v.ext}`;
  if (await fileExists(path)) return path; // already paid for: reuse it
  if (!process.env[KEYS[v.provider]]) return "skipped";
  if (v.provider === "google" && googleStoppedFor) return null;

  try {
    // The providers read their keys from process.env. This runs in Node, so keys never reach a browser.
    const { audio } = await speak(word, v);
    await writeFile(path, audio.uint8Array);
    console.log(`  ${v.id} ${word.hanzi}: generated`);
    return path;
  } catch (error) {
    console.error(`  ${v.id} ${word.hanzi}: failed: ${apiError(error).message ?? error.message}`);
    return null;
  }
}

function audioCell(path) {
  if (path === "skipped") return `<td class="none">not run (no key)</td>`;
  return path ? `<td><audio controls preload="none" src="${path}"></audio></td>` : `<td class="none">no recording</td>`;
}

function buildComparePage(rows) {
  const header = ["Word", "Listen for", "Native", ...VOICES.map((v) => v.label)].map((h) => `<th>${h}</th>`).join("");
  const body = rows
    .map(({ word, native, voices }) => `
      <tr>
        <td><div class="hanzi">${word.hanzi}</div><div class="pinyin">${word.pinyin}</div><div class="english">${word.english}</div></td>
        <td class="listen">${word.listenFor}</td>
        ${audioCell(native)}
        ${voices.map(audioCell).join("")}
      </tr>`)
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>TTS tone test</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 2rem; color: #1d2724; }
  table { border-collapse: collapse; }
  th, td { border-bottom: 1px solid #d5dedb; padding: .6rem .8rem; text-align: left; vertical-align: middle; }
  .hanzi { font-size: 1.1rem; color: #6b7a76; }
  .pinyin { font-size: 1.4rem; font-weight: 600; }
  .english { color: #6b7a76; font-size: .9rem; }
  .listen { max-width: 16rem; font-size: .9rem; }
  .none { color: #9aa8a4; font-style: italic; }
  audio { width: 11rem; }
</style>
</head>
<body>
<h1>TTS tone test</h1>
<p>OpenAI <code>gpt-4o-mini-tts</code> (shuts down Jan 6, 2027) vs Google <code>${GOOGLE_MODEL}</code>${
    googleLanguage ? ` (language <code>${googleLanguage}</code>)` : " (language detected by Gemini)"
  }.
For each word, play the native recording first, then each voice. Write your verdicts in <code>RESULTS.md</code>.</p>
<table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table>
</body>
</html>`;
}

async function main() {
  if (!Object.values(KEYS).some((key) => process.env[key])) {
    console.error("No API keys found. Copy .env.example to .env.local and paste your keys.");
    process.exit(1);
  }
  await mkdir(OUT_DIR, { recursive: true });

  const rows = [];
  for (const word of WORDS) {
    const native = await getNativeAudio(word);
    const voices = [];
    for (const v of VOICES) voices.push(await getTtsAudio(word, v));
    rows.push({ word, native, voices });
  }

  await writeFile("compare.html", buildComparePage(rows));
  if (googleStoppedFor) console.log(`\nStopped calling Google: ${googleStoppedFor}. Run again later; finished files are kept.`);
  console.log("\nDone. Open compare.html in your browser.");
}

main();
