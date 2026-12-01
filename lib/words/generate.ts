import "server-only";
import { generateText, NoObjectGeneratedError, Output } from "ai";
import { TEXT_MODEL } from "@/lib/ai";
import { groundWords } from "@/lib/dictionary/lookup";
import { consumeUsage } from "@/lib/usage";
import { buildPrompt, SYSTEM_PROMPT } from "./prompt";
import { GeneratedWords, type GenerateInput, type Suggestion } from "./schema";
import { getSavedWords } from "./store";
import { candidatesFor, savedKey, toSuggestion } from "./suggestions";

export type GenerateResult = { suggestions: Suggestion[]; raw: GeneratedWords };

/**
 * Add Words, step by step:
 *   1. count the call against today's cap
 *   2. ask the model for words as JSON matching the GeneratedWords schema
 *   3. check every word and example sentence against CC-CEDICT (one batch)
 *   4. return suggestions; nothing is saved until the user picks words
 */
export async function generateSuggestions(input: GenerateInput): Promise<GenerateResult> {
  await consumeUsage("generate");

  const savedWords = await getSavedWords();
  const raw = await askModel(input, savedWords.map((w) => w.hanzi));
  const words = raw.words.slice(0, input.count); // the schema can't enforce the count

  const pairs = words.map(candidatesFor);
  const results = await groundWords(pairs.flatMap((p) => [p.word, p.example]));
  const saved = new Set(savedWords.map((w) => savedKey(w.hanzi, w.pinyin)));

  const suggestions = words.map((word, i) => toSuggestion(word, results[2 * i], results[2 * i + 1], saved));
  return { suggestions, raw };
}

/** Structured output; if the reply doesn't match the schema, try once more (SPEC 8.1). */
async function askModel(input: GenerateInput, alreadySaved: string[]): Promise<GeneratedWords> {
  const request = {
    model: TEXT_MODEL,
    instructions: SYSTEM_PROMPT, // "system" is deprecated in AI SDK v7
    prompt: buildPrompt(input, alreadySaved),
    output: Output.object({ schema: GeneratedWords }),
  };
  try {
    return (await generateText(request)).output;
  } catch (error) {
    if (!NoObjectGeneratedError.isInstance(error)) throw error;
    return (await generateText(request)).output;
  }
}
