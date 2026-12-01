"use client";

import { useState } from "react";

/**
 * Audio playback in the browser. GET /api/audio?text=… serves cached audio
 * or makes it once (GET /api/episode-audio?… does the same for a whole episode).
 * Fetching (instead of <audio src>) lets us show the server's error message,
 * e.g. the daily TTS cap. Each address is fetched once per page visit, and
 * only one sound plays at a time.
 */

const audioUrls = new Map<string, Promise<string>>(); // request address → object URL of the audio
let current: HTMLAudioElement | null = null;

/** Fetch the audio at `src` once (later calls reuse it). Rejects with the server's error message. */
export function loadAudio(src: string): Promise<string> {
  let url = audioUrls.get(src);
  if (!url) {
    url = fetch(src).then(async (response) => {
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error ?? `Audio failed (HTTP ${response.status})`);
      }
      return URL.createObjectURL(await response.blob());
    });
    url.catch(() => audioUrls.delete(src)); // let a later click try again
    audioUrls.set(src, url);
  }
  return url;
}

function textAudioSrc(text: string, voice?: string): string {
  return `/api/audio?${new URLSearchParams({ text, ...(voice ? { voice } : {}) })}`;
}

/**
 * Play the audio at `src` (stopping whatever is playing). Resolves once playback starts.
 * `onEnd` runs once when it stops: finished = true if it played to the end, false if it
 * was paused or replaced by another sound. `onProgress` gets how far it has got (0–1).
 */
export async function playSource(
  src: string,
  rate = 1,
  onEnd?: (finished: boolean) => void,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  const url = await loadAudio(src);
  current?.pause();
  const audio = new Audio(url);
  audio.playbackRate = rate;
  let done = false;
  // At the natural end the browser fires "pause" and then "ended"; audio.ended tells them apart.
  audio.onended = audio.onpause = () => {
    if (done) return;
    done = true;
    onEnd?.(audio.ended);
  };
  if (onProgress) audio.ontimeupdate = () => audio.duration > 0 && onProgress(audio.currentTime / audio.duration);
  current = audio;
  try {
    await audio.play();
  } catch (error) {
    // AbortError: another sound started before this one did (e.g. Space during autoplay).
    // NotAllowedError: the browser blocks sound until you've clicked or pressed a key.
    // Both are expected, not failures, so stay quiet.
    if (error instanceof DOMException && (error.name === "AbortError" || error.name === "NotAllowedError")) {
      if (!done) {
        done = true;
        onEnd?.(false);
      }
      return;
    }
    throw error;
  }
}

/**
 * Play a word or sentence. `voice` = "second" picks the second TTS voice (episode speaker B).
 * Same `onEnd` as playSource.
 */
export function playAudio(text: string, rate = 1, onEnd?: (finished: boolean) => void, voice?: string): Promise<void> {
  return playSource(textAudioSrc(text, voice), rate, onEnd);
}

/** Stop whatever is playing (onEnd runs with finished = false). */
export function stopAudio(): void {
  current?.pause();
}

/** Fetch audio ahead of time (e.g. the answer while you think), without playing it. */
export function preloadAudio(text: string, voice?: string): void {
  loadAudio(textAudioSrc(text, voice)).catch(() => {}); // errors show up when the user presses play
}

type State = "idle" | "loading" | "playing" | "error";

/** Round play button for a word or sentence. Ported from the prototype's playBtn(). */
export function PlayButton({
  text,
  label,
  rate = 1,
  size = "md",
  voice,
}: {
  text: string;
  label: string;
  rate?: number; // 0.75 for "slow"
  size?: "sm" | "md";
  voice?: string; // "second" for episode speaker B; default main
}) {
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState<string | null>(null);

  async function play() {
    setState("loading");
    setError(null);
    try {
      await playAudio(text, rate, () => setState("idle"), voice);
      setState("playing");
    } catch (e) {
      setState("error");
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const dimensions = size === "sm" ? "size-[26px] [&_svg]:size-3" : "size-8 [&_svg]:size-3.5";
  const colors =
    state === "error"
      ? "border-bad text-bad"
      : state === "playing"
        ? "border-accent text-accent"
        : "border-line hover:border-accent hover:text-accent";

  return (
    <button
      type="button"
      onClick={play}
      disabled={state === "loading"}
      aria-label={`Play ${label}`}
      title={error ?? `Play ${label}`}
      className={`inline-grid flex-none place-items-center rounded-full border bg-surface ${dimensions} ${colors}`}
    >
      {state === "loading" ? (
        <span className="size-3 animate-spin rounded-full border-2 border-accent border-t-transparent motion-reduce:animate-none" />
      ) : state === "error" ? (
        <span aria-hidden="true" className="text-xs font-bold">
          !
        </span>
      ) : (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 4.5v15l13-7.5z" fill="currentColor" />
        </svg>
      )}
    </button>
  );
}
