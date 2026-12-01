/**
 * "Say" blocks: how the tutor marks Mandarin in its replies.
 *
 * The model writes   [[zh: 我想喝茶 | I'd like some tea]]
 * and the panel shows a play button, dictionary pinyin and the English.
 * The model never writes the pinyin itself: the dictionary decides it (lib/tutor/pinyin.ts).
 * Pure and browser-safe, so the panel can parse while the reply streams in.
 */

export type ReplySegment = { type: "text"; text: string } | { type: "say"; hanzi: string; english: string };

const SAY_BLOCK = /\[\[\s*zh\s*:\s*([^|\]]+?)\s*(?:\|\s*([^\]]*?)\s*)?\]\]/g;

export function parseReply(text: string): ReplySegment[] {
  // While streaming, a block may be half-written ("[[zh: 我想"): hide it until it closes.
  const open = text.lastIndexOf("[[");
  const visible = open !== -1 && text.indexOf("]]", open) === -1 ? text.slice(0, open) : text;

  // Say blocks render as their own boxes, so whitespace around them is dropped.
  const segments: ReplySegment[] = [];
  const pushText = (part: string) => {
    if (part.trim()) segments.push({ type: "text", text: part.trim() });
  };
  let last = 0;
  for (const match of visible.matchAll(SAY_BLOCK)) {
    pushText(visible.slice(last, match.index));
    segments.push({ type: "say", hanzi: match[1].trim(), english: (match[2] ?? "").trim() });
    last = match.index + match[0].length;
  }
  pushText(visible.slice(last));
  return segments;
}
