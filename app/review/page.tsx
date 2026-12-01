import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Reviewer } from "@/components/reviewer";
import { ViewHeader } from "@/components/view-header";
import { getQueue, type Queue } from "@/lib/review/queue";

export const metadata: Metadata = { title: "Review" };

export default function ReviewPage() {
  return (
    <Suspense fallback={<ViewHeader title="Review" description="Loading your cards…" />}>
      <ReviewSession />
    </Suspense>
  );
}

/** Reads the queue per request (Cache Components: connection() + the Suspense above). */
async function ReviewSession() {
  await connection();
  let queue: Queue;
  try {
    queue = await getQueue();
  } catch (error) {
    return (
      <>
        <ViewHeader title="Review" description="Couldn't load your cards." />
        <p role="alert" className="rounded-lg border border-bad px-3.5 py-2.5 text-sm text-bad">
          {error instanceof Error ? error.message : String(error)}
        </p>
      </>
    );
  }
  return <Reviewer initial={queue} />;
}
