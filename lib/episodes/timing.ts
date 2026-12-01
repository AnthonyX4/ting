/**
 * Which line is playing, estimated from how far the whole-dialogue audio has got (D24).
 * The audio has no timestamps, so each line gets a share of the time in proportion to
 * its length in characters, plus a little for the pause between turns. Pure, so it's
 * testable, and safe to import in the browser.
 */

const PAUSE_WEIGHT = 3; // about the time of 3 characters between two turns

export function lineAtFraction(lines: readonly { hanzi: string }[], fraction: number): number {
  if (lines.length === 0) return -1;
  const weights = lines.map((line) => [...line.hanzi].length + PAUSE_WEIGHT);
  const total = weights.reduce((sum, w) => sum + w, 0);
  let end = 0;
  for (let i = 0; i < weights.length; i++) {
    end += weights[i];
    if (fraction < end / total) return i;
  }
  return lines.length - 1;
}
