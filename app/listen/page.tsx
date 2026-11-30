import type { Metadata } from "next";
import { ComingInStep, ViewHeader } from "@/components/view-header";

export const metadata: Metadata = { title: "Listening" };

export default function ListeningPage() {
  return (
    <>
      <ViewHeader title="Listening" description="A short daily dialogue built from the words you're due to review." />
      <ComingInStep step={9} what="The daily listening episode" />
    </>
  );
}
