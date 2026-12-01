import type { NextRequest } from "next/server";
import { isSpeakable, isVoice, TTS } from "@/lib/audio/keys";
import { getAudio } from "@/lib/audio/service";
import { UsageLimitError } from "@/lib/usage";

/**
 * GET /api/audio?text=奶茶 → audio/mpeg   (optional &voice=marin; default cedar)
 * A route handler (not a server action) because the browser fetches it like a
 * file. The bucket is private, so the server streams the bytes.
 */
export async function GET(request: NextRequest) {
  const text = request.nextUrl.searchParams.get("text")?.trim() ?? "";
  if (!isSpeakable(text)) {
    return Response.json({ error: "Pass ?text= with Chinese characters (at most 60)." }, { status: 400 });
  }
  const voice = request.nextUrl.searchParams.get("voice") ?? TTS.voice;
  if (!isVoice(voice)) return Response.json({ error: `Unknown voice "${voice}".` }, { status: 400 });

  try {
    const { bytes, source } = await getAudio(text, voice);
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "private, max-age=604800", // the browser may reuse it for a week
        "X-Audio-Source": source,
      },
    });
  } catch (error) {
    if (error instanceof UsageLimitError) return Response.json({ error: error.message }, { status: 429 });
    console.error(`Audio for "${text}" failed:`, error);
    return Response.json({ error: error instanceof Error ? error.message : "Audio failed." }, { status: 502 });
  }
}
