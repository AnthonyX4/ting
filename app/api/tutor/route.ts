import { convertToModelMessages, streamText, validateUIMessages, type UIMessage } from "ai";
import { z } from "zod";
import { TEXT_MODEL } from "@/lib/ai";
import { loadTutorContext } from "@/lib/tutor/context";
import { buildInstructions } from "@/lib/tutor/prompt";
import { consumeUsage, UsageLimitError } from "@/lib/usage";

/**
 * POST /api/tutor: the tutor panel's chat (useChat in components/tutor-panel.tsx).
 * A route handler, not a server action, because the reply streams back.
 * Body: { messages: UIMessage[], wordId: number | null }
 */

const MAX_HISTORY = 20; // older turns are dropped to keep each request small and cheap

const Body = z.object({
  messages: z.array(z.unknown()).min(1),
  wordId: z.number().int().positive().nullable().default(null),
});

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response("Invalid request.", { status: 400 });

  let messages: UIMessage[];
  try {
    messages = await validateUIMessages({ messages: parsed.data.messages.slice(-MAX_HISTORY) });
  } catch {
    return new Response("Invalid messages.", { status: 400 });
  }

  try {
    await consumeUsage("tutor");
    const context = await loadTutorContext(parsed.data.wordId);
    const result = streamText({
      model: TEXT_MODEL,
      instructions: buildInstructions(context),
      messages: await convertToModelMessages(messages),
    });
    return result.toUIMessageStreamResponse();
  } catch (error) {
    if (error instanceof UsageLimitError) return new Response(error.message, { status: 429 });
    console.error("Tutor failed:", error);
    return new Response(error instanceof Error ? error.message : "The tutor failed.", { status: 502 });
  }
}
