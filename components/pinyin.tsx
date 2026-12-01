/**
 * Pinyin coloured by tone (Pleco convention: 1 red, 2 green, 3 blue,
 * 4 purple, neutral grey). Ported from the prototype's pinyinHTML();
 * the pitch-contour marks come with the review card in step 6.
 */

const TONE_MARKS: Record<1 | 2 | 3 | 4, string> = {
  1: "āēīōūǖ",
  2: "áéíóúǘ",
  3: "ǎěǐǒǔǚ",
  4: "àèìòùǜ",
};

// Full class names (not built from strings) so Tailwind sees and generates them.
const TONE_CLASS = ["", "text-t1", "text-t2", "text-t3", "text-t4", "text-t5"] as const;

export type Tone = 1 | 2 | 3 | 4 | 5;

/** Tone of one tone-marked syllable; no mark means neutral (5). */
export function toneOf(syllable: string): Tone {
  const lower = syllable.normalize("NFC").toLowerCase();
  for (const tone of [1, 2, 3, 4] as const) {
    if (Array.from(lower).some((ch) => TONE_MARKS[tone].includes(ch))) return tone;
  }
  return 5;
}

/** Tone-marked pinyin with one space between syllables, e.g. "nǎi chá". */
export function Pinyin({ text, className = "" }: { text: string; className?: string }) {
  const syllables = text.split(/\s+/).filter(Boolean);
  return (
    <span className={`inline-flex flex-wrap gap-x-[.3em] ${className}`}>
      {syllables.map((syllable, i) => {
        const tone = toneOf(syllable);
        return (
          <span key={i} className={TONE_CLASS[tone]} title={tone === 5 ? "Neutral tone" : `Tone ${tone}`}>
            {syllable}
          </span>
        );
      })}
    </span>
  );
}
