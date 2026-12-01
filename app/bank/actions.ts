"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { deleteDeck, deleteWord, renameDeck } from "@/lib/bank/manage";

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };

const Id = z.number().int().positive();

async function run(work: () => Promise<string>): Promise<ActionResult> {
  try {
    const message = await work();
    revalidatePath("/", "layout"); // the bank and the nav's decks and counts
    return { ok: true, message };
  } catch (error) {
    console.error(error);
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export async function deleteDeckAction(deckId: unknown): Promise<ActionResult> {
  const id = Id.safeParse(deckId);
  if (!id.success) return { ok: false, error: "Invalid deck." };
  return run(async () => {
    const { name, words } = await deleteDeck(id.data);
    return `Deleted “${name}” and its ${words} word${words === 1 ? "" : "s"}.`;
  });
}

export async function deleteWordAction(wordId: unknown): Promise<ActionResult> {
  const id = Id.safeParse(wordId);
  if (!id.success) return { ok: false, error: "Invalid word." };
  return run(async () => {
    await deleteWord(id.data);
    return "Word deleted.";
  });
}

const RenameInput = z.object({ deckId: Id, name: z.string().trim().min(1, "Give the deck a name.").max(80) });

export async function renameDeckAction(input: unknown): Promise<ActionResult> {
  const parsed = RenameInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid name." };
  return run(async () => {
    await renameDeck(parsed.data.deckId, parsed.data.name);
    return `Renamed to “${parsed.data.name}”.`;
  });
}
