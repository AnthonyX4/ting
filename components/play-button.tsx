"use client";

import { useState } from "react";

/**
 * Audio playback in the browser. GET /api/audio?text=… serves cached audio
 * or makes it once. Fetching (instead of <audio src>) lets us show the
 * server's error message, e.g. the daily TTS cap. Each text is fetched once
 * per page visit, and only one sound plays at a time.
 */

const audioUrls = new Map<string, Promise<string>>(); // text → object URL of the mp3
let current: HTMLAudioElement | null = null;

function audioUrl(text: string): Promise<string> {
  let url = audioUrls.get(text);
  if (!url) {
    url = fetch(`/api/audio?text=${encodeURIComponent(text)}`).then(async (response) => {
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error ?? `Audio failed (HTTP ${response.status})`);
      }
      return URL.createObjectURL(await response.blob());
    });
    url.catch(() => audioUrls.delete(text)); // let a later click try again
    audioUrls.set(text, url);
  }
  return url;
}

/**
 * Play text (stopping whatever is playing). Resolves once playback starts;
 * `onEnd` runs when it finishes or is stopped. Used by buttons and keyboard shortcuts.
 */
export async function playAudio(text: string, rate = 1, onEnd?: () => void): Promise<void> {
  const url = await audioUrl(text);
  current?.pause();
  const audio = new Audio(url);
  audio.playbackRate = rate;
  audio.onended = audio.onpause = () => onEnd?.();
  current = audio;
  try {
    await audio.play();
  } catch (error) {
    // AbortError: another sound started before this one did (e.g. Space during autoplay).
    // NotAllowedError: the browser blocks sound until you've clicked or pressed a key.
    // Both are expected, not failures, so stay quiet.
    if (error instanceof DOMException && (error.name === "AbortError" || error.name === "NotAllowedError")) {
      onEnd?.();
      return;
    }
    throw error;
  }
}

/** Fetch audio ahead of time (e.g. the answer while you think), without playing it. */
export function preloadAudio(text: string): void {
  audioUrl(text).catch(() => {}); // errors show up when the user presses play
}

type State = "idle" | "loading" | "playing" | "error";

/** Round play button for a word or sentence. Ported from the prototype's playBtn(). */
export function PlayButton({
  text,
  label,
  rate = 1,
  size = "md",
}: {
  text: string;
  label: string;
  rate?: number; // 0.75 for "slow"
  size?: "sm" | "md";
}) {
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState<string | null>(null);

  async function play() {
    setState("loading");
    setError(null);
    try {
      await playAudio(text, rate, () => setState("idle"));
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
