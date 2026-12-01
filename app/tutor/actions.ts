"use server";

import { z } from "zod";
import { sentencePinyin } from "@/lib/dictionary/lookup";

const Texts = z.array(z.string().max(120)).min(1).max(50);

/** Pinyin for the Mandarin in a tutor reply, decided by the dictionary (not the model). */
export async function pinyinAction(texts: unknown): Promise<string[] | null> {
  const parsed = Texts.safeParse(texts);
  if (!parsed.success) return null;
  try {
    return await sentencePinyin(parsed.data);
  } catch (error) {
    console.error("Pinyin lookup failed:", error);
    return null;
  }
}
