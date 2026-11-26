// Step 1 experiment: do OpenAI's Mandarin voices get the tones right?
//
// What it does:
//   1. Downloads a native-speaker recording of each word (audio-cmn, free).
//   2. Asks OpenAI to say each word in each voice (costs a fraction of a cent).
//   3. Writes compare.html so you can play them side by side.
//
// Run from this folder, on Windows:
//   npm install
//   copy .env.example .env.local   (then paste your key into .env.local)
//   npm run generate
//   open compare.html in your browser
//
// Running it again only fetches what's missing, so it never pays twice for
// the same file. That's the same "generate once, cache forever" idea the app uses.

import { access, mkdir, writeFile } from "node:fs/promises";
import { generateSpeech } from "ai";
import { openai } from "@ai-sdk/openai";
import { WORDS } from "./words.mjs";

const MODEL = "gpt-4o-mini-tts";
const VOICES = ["marin", "cedar"]; // OpenAI's recommended voices for this model
const INSTRUCTIONS =
  "Speak Standard Mandarin Chinese (Putonghua) like a native speaker recording a dictionary entry. " +
  "Say only the given text, clearly and slightly slowly, with careful, accurate tones.";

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

// AI recording for one word in one voice. Returns the file path, or null on error.
async function getTtsAudio(word, voice) {
  const path = `${OUT_DIR}/${word.id}-${voice}.mp3`;
  if (await fileExists(path)) return path; // already paid for: reuse it

  try {
    // The OpenAI key is read from process.env.OPENAI_API_KEY by the provider.
    // This runs in Node (our "server"), so the key never reaches a browser.
    const { audio } = await generateSpeech({
      model: openai.speech(MODEL),
      text: word.hanzi,
      voice,
      instructions: INSTRUCTIONS,
    });
    await writeFile(path, audio.uint8Array);
    console.log(`  ${voice} ${word.hanzi}: generated`);
    return path;
  } catch (error) {
    console.error(`  ${voice} ${word.hanzi}: failed: ${error.message}`);
    return null;
  }
}

function audioCell(path) {
  return path ? `<td><audio controls preload="none" src="${path}"></audio></td>` : `<td class="none">no recording</td>`;
}

function buildComparePage(rows) {
  const header = ["Word", "Listen for", "Native", ...VOICES].map((h) => `<th>${h}</th>`).join("");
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
  .listen { max-width: 18rem; font-size: .9rem; }
  .none { color: #9aa8a4; font-style: italic; }
  audio { width: 12rem; }
</style>
</head>
<body>
<h1>TTS tone test</h1>
<p>Model: <code>${MODEL}</code>. For each word, play the native recording first, then each voice.
Write your verdicts in <code>RESULTS.md</code>.</p>
<table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table>
</body>
</html>`;
}

async function main() {
  if (!process.env.OPENAI_API_KEY) {
    console.error("Missing OPENAI_API_KEY. Copy .env.example to .env.local and paste your key.");
    process.exit(1);
  }
  await mkdir(OUT_DIR, { recursive: true });

  const rows = [];
  for (const word of WORDS) {
    const native = await getNativeAudio(word);
    const voices = [];
    for (const voice of VOICES) voices.push(await getTtsAudio(word, voice));
    rows.push({ word, native, voices });
  }

  await writeFile("compare.html", buildComparePage(rows));
  console.log("\nDone. Open compare.html in your browser.");
}

main();
