/**
 * Display helpers shared by the server and the review UI. No ts-fsrs import,
 * so the browser bundle stays small.
 */

export const GRADE_NAMES = ["Again", "Hard", "Good", "Easy"] as const; // ratings 1–4
export const STATE_NAMES = ["New", "Learning", "Review", "Relearning"] as const; // cards.state 0–3

export const SOURCE_NAMES: Record<string, string> = {
  ai_verified: "AI · in CC-CEDICT",
  ai_corrected: "AI · pinyin corrected",
  ai_phrase: "AI · phrase",
  hsk: "HSK list",
  extension: "Saved from the web",
};

/** Short human interval: 1m, 10m, 3h, 4d, 2mo, 1.5y. */
export function formatInterval(from: Date, to: Date): string {
  const minutes = Math.max(1, Math.round((to.getTime() - from.getTime()) / 60_000));
  if (minutes < 60) return `${minutes}m`;
  const hours = minutes / 60;
  if (hours < 24) return `${Math.round(hours)}h`;
  const days = hours / 24;
  if (days < 30) return `${Math.round(days)}d`;
  if (days < 365) return `${Math.round(days / 30)}mo`;
  return `${Math.round((days / 365) * 10) / 10}y`;
}
