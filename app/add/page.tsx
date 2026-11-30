import type { Metadata } from "next";
import { ComingInStep, ViewHeader } from "@/components/view-header";

export const metadata: Metadata = { title: "Add words" };

export default function AddWordsPage() {
  return (
    <>
      <ViewHeader
        title="Add words"
        description="Describe a topic or paste English words. Suggestions are checked against CC-CEDICT before they reach a deck."
      />
      <ComingInStep step={4} what="AI word generation with dictionary checks" />
    </>
  );
}
