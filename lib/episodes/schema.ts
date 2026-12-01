import { z } from "zod";
import type { Voice } from "@/lib/audio/keys";

/**
 * Shapes for the daily listening episode (SPEC 4.5, 8.4):
 *   EpisodeDraft  what the LLM must return (validated by the AI SDK)
 *   Episode       what is stored and shown: dictionary pinyin and word links added in code
 */

export const SPEAKERS = ["A", "B"] as const;
export type Speaker = (typeof SPEAKERS)[number];

/** Each speaker has their own TTS voice, so you can hear who is talking. */
export const SPEAKER_VOICES: Record<Speaker, Voice> = { A: "cedar", B: "marin" };

// No min/max here: OpenAI's strict structured output ignores them, so limits are applied in code (build.ts).
export const EpisodeDraft = z.object({
  title: z.string().describe("A short English title for the scene, e.g. 'Ordering at the tea shop'"),
  speakers: z.object({
    A: z.string().describe("Who speaker A is, in English, e.g. 'Waiter'"),
    B: z.string().describe("Who speaker B is, in English, e.g. 'You'"),
  }),
  lines: z.array(
    z.object({
      speaker: z.enum(SPEAKERS),
      hanzi: z.string().describe("One short spoken sentence in Simplified Chinese"),
      english: z.string().describe("Natural English translation of the line"),
    }),
  ),
  quiz: z.array(
    z.object({
      question: z.string().describe("A question in English about what happens in the dialogue"),
      options: z.array(z.string()).describe("3 or 4 short answer options in English"),
      answerIndex: z.number().int().describe("Index of the correct option"),
    }),
  ),
});
export type EpisodeDraft = z.infer<typeof EpisodeDraft>;

/**
 * Why a word is in today's episode:
 *   due     a review card is due today
 *   recent  studied recently (fills in when few words are due)
 *   new     not studied yet: you meet it in context first
 */
export const FOCUS_KINDS = ["due", "recent", "new"] as const;
export type FocusKind = (typeof FOCUS_KINDS)[number];

export const FocusWord = z.object({
  id: z.number().int(),
  hanzi: z.string(),
  pinyin: z.string(),
  english: z.string(),
  kind: z.enum(FOCUS_KINDS),
});
export type FocusWord = z.infer<typeof FocusWord>;

export const EpisodeLine = z.object({
  speaker: z.enum(SPEAKERS),
  hanzi: z.string(),
  pinyin: z.string(), // from CC-CEDICT, not the model
  english: z.string(),
  wordIds: z.array(z.number().int()), // focus words found in this line (found by code, not the model)
});
export type EpisodeLine = z.infer<typeof EpisodeLine>;

export const QuizQuestion = z.object({
  question: z.string(),
  options: z.array(z.string()),
  answerIndex: z.number().int(),
});
export type QuizQuestion = z.infer<typeof QuizQuestion>;

/** A stored episode, as read back from the database (validated, since jsonb has no shape). */
export const Episode = z.object({
  day: z.string(), // YYYY-MM-DD, local
  title: z.string(),
  speakers: z.object({ A: z.string(), B: z.string() }),
  words: z.array(FocusWord),
  lines: z.array(EpisodeLine),
  quiz: z.array(QuizQuestion),
});
export type Episode = z.infer<typeof Episode>;
