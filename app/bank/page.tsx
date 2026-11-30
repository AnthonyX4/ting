import type { Metadata } from "next";
import { ComingInStep, ViewHeader } from "@/components/view-header";

export const metadata: Metadata = { title: "Word bank" };

export default function WordBankPage() {
  return (
    <>
      <ViewHeader title="Word bank" description="Every saved word, its status and when it's next due." />
      <ComingInStep step={7} what="The searchable word table" />
    </>
  );
}
