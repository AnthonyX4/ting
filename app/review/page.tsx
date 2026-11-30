import type { Metadata } from "next";
import { ComingInStep, ViewHeader } from "@/components/view-header";

export const metadata: Metadata = { title: "Review" };

export default function ReviewPage() {
  return (
    <>
      <ViewHeader title="Review" description="Listen, recall, grade. Cards come back when you're about to forget them." />
      <ComingInStep step={6} what="Audio-first review with FSRS scheduling" />
    </>
  );
}
