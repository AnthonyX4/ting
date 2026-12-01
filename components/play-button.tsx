"use client";

import { useState } from "react";

/**
 * Round play button for a word or sentence. Fetches GET /api/audio?text=…,
 * which serves cached audio or makes it once. Ported from the prototype's playBtn().
 *
 * Fetching (instead of <audio src>) lets us show the server's error message,
 * e.g. the daily TTS cap. Each text is fetched once per page visit.
 */

const audioUrls = new Map<string, Promise<string>>(); // text → object URL of the mp3
let current: HTMLAudioElement | null = null; // one sound at a time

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

type State = "idle" | "loading" | "playing" | "error";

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
      const url = await audioUrl(text);
      current?.pause();
      const audio = new Audio(url);
      audio.playbackRate = rate;
      audio.onended = audio.onpause = () => setState("idle");
      current = audio;
      await audio.play();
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
