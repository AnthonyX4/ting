import type { Metadata } from "next";
import { AddWords } from "@/components/add-words";
import { ViewHeader } from "@/components/view-header";

export const metadata: Metadata = { title: "Add words" };

export default function AddWordsPage() {
  return (
    <>
      <ViewHeader
        title="Add words"
        description="Describe a topic or paste English words. The model suggests Mandarin vocabulary, and every word and example sentence is checked against CC-CEDICT before it reaches a deck."
      />
      <AddWords />
    </>
  );
}
