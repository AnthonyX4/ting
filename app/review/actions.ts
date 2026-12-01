"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getQueue, gradeCard, type Queue } from "@/lib/review/queue";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

const GradeInput = z.object({
  cardId: z.number().int().positive(),
  grade: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  deckId: z.number().int().positive().nullable(), // studying one deck, or null for all decks
});

/** Grade the current card, then return the next one from the same deck (saves a round trip). */
export async function gradeAction(input: unknown): Promise<ActionResult<Queue>> {
  const parsed = GradeInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid grade." };

  try {
    await gradeCard(parsed.data.cardId, parsed.data.grade);
    const next = await getQueue(new Date(), parsed.data.deckId);
    revalidatePath("/", "layout"); // refresh the Due/New/Known counts in the left nav
    return { ok: true, data: next };
  } catch (error) {
    console.error("Grading failed:", error);
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
