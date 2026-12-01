/**
 * Pinyin coloured by tone (Pleco convention: 1 red, 2 green, 3 blue,
 * 4 purple, neutral grey), optionally with a small pitch-contour line under
 * each syllable. Ported from the prototype's pinyinHTML() and contour().
 */

const TONE_MARKS: Record<1 | 2 | 3 | 4, string> = {
  1: "āēīōūǖ",
  2: "áéíóúǘ",
  3: "ǎěǐǒǔǚ",
  4: "àèìòùǜ",
};

// Full class names (not built from strings) so Tailwind sees and generates them.
const TONE_CLASS = ["", "text-t1", "text-t2", "text-t3", "text-t4", "text-t5"] as const;

// Pitch shapes on a 24×14 box: 1 high flat, 2 rising, 3 dip, 4 falling; neutral is a dot.
const CONTOURS: Record<1 | 2 | 3 | 4, string> = {
  1: "M2 3 L22 3",
  2: "M2 11 L22 2",
  3: "M2 6 L9 12 L22 3",
  4: "M2 2 L22 12",
};

export type Tone = 1 | 2 | 3 | 4 | 5;

/** Tone of one tone-marked syllable; no mark means neutral (5). */
export function toneOf(syllable: string): Tone {
  const lower = syllable.normalize("NFC").toLowerCase();
  for (const tone of [1, 2, 3, 4] as const) {
    if (Array.from(lower).some((ch) => TONE_MARKS[tone].includes(ch))) return tone;
  }
  return 5;
}

function Contour({ tone }: { tone: Tone }) {
  return (
    <svg viewBox="0 0 24 14" aria-hidden="true" className="mt-[3px] h-[.7em] w-[1.1em]">
      {tone === 5 ? (
        <circle cx="12" cy="7" r="2.6" fill="currentColor" />
      ) : (
        <path d={CONTOURS[tone]} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

/** Tone-marked pinyin with one space between syllables, e.g. "nǎi chá". */
export function Pinyin({ text, contours = false, className = "" }: { text: string; contours?: boolean; className?: string }) {
  const syllables = text.split(/\s+/).filter(Boolean);
  return (
    <span className={`inline-flex flex-wrap gap-x-[.3em] ${className}`}>
      {syllables.map((syllable, i) => {
        const tone = toneOf(syllable);
        return (
          <span
            key={i}
            className={`${TONE_CLASS[tone]} ${contours ? "inline-flex flex-col items-center leading-[1.1]" : ""}`}
            title={tone === 5 ? "Neutral tone" : `Tone ${tone}`}
          >
            {syllable}
            {contours && <Contour tone={tone} />}
          </span>
        );
      })}
    </span>
  );
}
