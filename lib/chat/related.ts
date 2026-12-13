// "Related" follow-up questions after a web-search answer. The model ends the reply with one hidden line:
//   [[related: First question? | Second question? | Third question?]]
// Unlike quiz/remember markers, this line is KEPT in the saved reply (so the list survives a reload without a
// migration). Every reader of reply text therefore hides it: the rendered answer, copy, export, read-aloud, voice
// mode and the history sent to any model. Questions are model output shaped by web pages: they are shown as plain
// text only, capped in number and length, and sent only when the student clicks one.

/** UI parsing caps (not cost settings). */
export const RELATED_MAX = 3;
export const RELATED_MAX_CHARS = 150;

/** The instruction added to the system text when web results are present (see lib/chat/context.ts). */
export const RELATED_INSTRUCTION =
  "At the very end of your reply, on its own line, add exactly 3 short follow-up questions the student might ask next, " +
  "written as the student would ask them, in this exact hidden format: [[related: First question? | Second question? | Third question?]] " +
  "No citations, links or Markdown inside it, and don't mention it in your answer.";

// A complete marker: keyword, colon, then the rest of that line up to the LAST "]]" on it (so a stray "[[" or "]]"
// inside still hides as one piece). Nothing outside a single line is ever matched.
const COMPLETE = /[ \t]*\n?[ \t]*\[\[\s*related\s*:([^\n]*)\]\]/gi;
// An opened marker that never closes on its line (cut-off or malformed): hide the rest of that line.
const UNCLOSED = /[ \t]*\[\[\s*related\s*:[^\n]*/gi;
// While streaming: an unfinished start of a marker at the very end ("[[", "[[rel", "[[ related").
const PARTIAL_END = /\s*\[\[\s*(r(e(l(a(t(e(d\s*)?)?)?)?)?)?)?$/i;
// While streaming only: a lone "[" at the very end could become "[[".
const LONE_BRACKET_END = /\s*\[$/;

function strip(text: string, final: boolean): string {
  let out = text.replace(COMPLETE, "").replace(UNCLOSED, "").replace(PARTIAL_END, "");
  if (!final) out = out.replace(LONE_BRACKET_END, "");
  return out;
}

/**
 * Hide Related markers. While streaming (`final` false) this also hides an unfinished marker at the end, down to a
 * single trailing "[". On final text a lone trailing "[" is ordinary text and is kept.
 */
export function hideRelatedMarkers(text: string, final = false): string {
  return strip(text, final);
}

/** Tidy one question: plain text, no citation tags, Markdown, bullets or quotes. Null when unusable. */
export function tidyQuestion(raw: string): string | null {
  if (/https?:\/\/|www\.|<[^>]*>/i.test(raw)) return null; // links or HTML
  let q = raw
    .replace(/\[[SW]\d+\]/gi, "")
    .replace(/[*_`#>~]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:[-•]|\d+[.)])\s*/, "")
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
    .trim();
  if (!q || q.length > RELATED_MAX_CHARS) return null;
  if (/[[\]<>]/.test(q)) return null; // leftover brackets or marker syntax
  if (!/[\p{L}\p{N}]/u.test(q)) return null;
  q = q.charAt(0).toUpperCase() + q.slice(1);
  return q;
}

/**
 * The reply without any Related marker, and the questions from the LAST complete marker (the end-of-reply one),
 * at most 3 valid, unique ones in order. Missing or malformed markers give no questions; nothing throws.
 */
export function parseRelated(text: string): { clean: string; questions: string[] } {
  let body: string | null = null;
  for (const m of text.matchAll(COMPLETE)) body = m[1];
  const questions: string[] = [];
  if (body !== null && !body.includes("[[")) { // a nested "[[" means the marker is garbled: hide it, list nothing
    const seen = new Set<string>();
    for (const part of body.split("|")) {
      const q = tidyQuestion(part);
      if (!q || seen.has(q.toLowerCase())) continue;
      seen.add(q.toLowerCase());
      questions.push(q);
      if (questions.length === RELATED_MAX) break;
    }
  }
  const clean = strip(text, true).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return { clean, questions };
}

/** The canonical marker line for a list of questions ("" when there are none). */
export const relatedMarker = (questions: string[]): string => (questions.length ? `[[related: ${questions.join(" | ")}]]` : "");
