import { z } from "zod";

/**
 * Shapes for the Add Words flow:
 *   GeneratedWords  what the LLM must return (validated by the AI SDK)
 *   Suggestion      a checked word, sent to the browser
 *   SaveWordsInput  what the browser sends back to save
 */

export const LEVELS = {
  "hsk1-2": "Beginner (HSK 1–2)",
  hsk3: "Elementary (HSK 3)",
  hsk4: "Intermediate (HSK 4)",
} as const;
export type Level = keyof typeof LEVELS;

export const WORD_COUNTS = [6, 10, 15] as const;

export const GenerateInput = z.object({
  topic: z.string().trim().min(1, "Type a topic or some English words.").max(300),
  level: z.enum(["hsk1-2", "hsk3", "hsk4"]),
  count: z.union([z.literal(6), z.literal(10), z.literal(15)]),
});
export type GenerateInput = z.infer<typeof GenerateInput>;

// No min/max constraints here: OpenAI's strict structured output ignores most
// of them, so the count is enforced in code instead. Descriptions go to the model.
const syllables = z
  .array(z.string())
  .describe('One numbered pinyin syllable per Chinese character, e.g. ["nai3", "cha2"]');

export const GeneratedWords = z.object({
  words: z.array(
    z.object({
      hanzi: z.string().describe("The word in Simplified Chinese characters"),
      pinyin: syllables,
      english: z.string().describe("A short English gloss for the sense used in this topic"),
      example: z.object({
        hanzi: z.string().describe("One short example sentence in Simplified Chinese"),
        pinyin: syllables,
        english: z.string().describe("Natural English translation of the example"),
      }),
    }),
  ),
});
export type GeneratedWords = z.infer<typeof GeneratedWords>;
export type GeneratedWord = GeneratedWords["words"][number];

export type WordStatus = "verified" | "corrected" | "phrase" | "dropped";

/**
 * How the example sentence's pinyin was checked:
 *   dictionary  every word of the sentence is in CC-CEDICT; pinyin comes from it
 *   corrected   same, and it differs from what the model wrote
 *   unchecked   some part isn't in CC-CEDICT; the model's pinyin is shown as is
 */
export type ExampleCheck = "dictionary" | "corrected" | "unchecked";

export const Suggestion = z.object({
  hanzi: z.string().min(1),
  pinyin: z.string().min(1), // tone marks, e.g. "nǎi chá" (the dictionary's when checked)
  english: z.string().min(1), // the model's gloss for this topic
  status: z.enum(["verified", "corrected", "phrase", "dropped"]),
  modelPinyin: z.string(), // what the model wrote, in tone marks (shown when corrected)
  definitions: z.array(z.string()), // CC-CEDICT glosses; for phrases, one line per part
  cedictId: z.number().int().nullable(), // null for phrases and dropped words
  example: z.object({
    hanzi: z.string(),
    pinyin: z.string(),
    english: z.string(),
    check: z.enum(["dictionary", "corrected", "unchecked"]),
  }),
  alreadySaved: z.boolean(),
});
export type Suggestion = z.infer<typeof Suggestion>;

export const SaveWordsInput = z.object({
  deckName: z.string().trim().min(1, "Give the deck a name.").max(80),
  topic: z.string().trim().max(300),
  words: z.array(Suggestion).min(1, "Pick at least one word.").max(30),
});
export type SaveWordsInput = z.infer<typeof SaveWordsInput>;
