"use server";

import { revalidatePath } from "next/cache";
import { generateSuggestions, type GenerateResult } from "@/lib/words/generate";
import { GenerateInput, SaveWordsInput } from "@/lib/words/schema";
import { saveWords, type SaveResult } from "@/lib/words/store";

/**
 * Server actions for the Add Words page. Thin: validate the input (anything
 * from the browser is untrusted), call lib/words, turn errors into messages.
 */

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

export async function generateAction(input: unknown): Promise<ActionResult<GenerateResult>> {
  const parsed = GenerateInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };

  try {
    return { ok: true, data: await generateSuggestions(parsed.data) };
  } catch (error) {
    return failure("Generating words failed", error);
  }
}

export async function saveAction(input: unknown): Promise<ActionResult<SaveResult>> {
  const parsed = SaveWordsInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };

  try {
    const result = await saveWords(parsed.data);
    revalidatePath("/", "layout"); // refresh the deck list and counts in the left nav
    return { ok: true, data: result };
  } catch (error) {
    return failure("Saving words failed", error);
  }
}

function failure(context: string, error: unknown): { ok: false; error: string } {
  console.error(`${context}:`, error);
  return { ok: false, error: error instanceof Error ? error.message : String(error) };
}
