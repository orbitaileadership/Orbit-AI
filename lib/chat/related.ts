// "Related" follow-up questions after a web-search answer. The model ends the reply with one hidden marker (one line,
// though a body over several lines up to "]]" is accepted):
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

/** Longest marker body looked at for a closing "]]" (3 questions of 150 characters plus separators, with room). */
export const RELATED_MAX_BODY = 600;

const OPEN = /\[\[\s*related\s*:/gi;
// While streaming: an unfinished start of a marker at the very end ("[[", "[[rel", "[[ related").
const PARTIAL_END = /\[\[\s*(r(e(l(a(t(e(d\s*)?)?)?)?)?)?)?$/i;
// While streaming only: a lone "[" at the very end could become "[[".
const LONE_BRACKET_END = /\[$/;
// Code is never touched (same spans prepareMarkdown leaves alone): fenced blocks and inline code.
const CODE = /```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]+`/g;
// What may share a line with a marker and goes with it: a bullet or heading mark and a short label before it,
// punctuation or emphasis after it.
const LEAD = /^[ \t]*(?:#{1,6}[ \t]*)?(?:[-*•+]|\d+[.)])?[ \t]*(?:\*\*|__|\*|_)?[ \t]*(?:(?:related|follow[- ]?ups?)(?:[ \t]+questions?)?)?[ \t]*:?[ \t]*(?:\*\*|__|\*|_)?[ \t]*:?[ \t]*$/i;
const TRAIL = /^[ \t.,;:!?)*_]*$/;
const LABEL_LINE = /^[ \t]*(?:#{1,6}[ \t]*)?(?:\*\*|__|\*|_)?[ \t]*(?:related|follow[- ]?ups?)(?:[ \t]+questions?)?[ \t]*:?[ \t]*(?:\*\*|__|\*|_)?[ \t]*:?[ \t]*$/i;

type Found = { start: number; end: number; body: string | null }; // body null: unclosed or garbled

/** Text with code replaced by same-length filler (newlines kept), so marker searches never match inside code. */
function maskCode(text: string): string {
  return text.replace(CODE, (c) => c.replace(/[^\n]/g, "\u0001"));
}

/** Widen a marker's range to its whole line when the rest of the line is only a bullet, label or punctuation. */
function widen(masked: string, start: number, end: number, trailing: boolean): [number, number] {
  const lineStart = masked.lastIndexOf("\n", start - 1) + 1;
  const nl = masked.indexOf("\n", end);
  const lineEnd = nl < 0 ? masked.length : nl;
  const leadOk = LEAD.test(masked.slice(lineStart, start));
  const trailOk = !trailing || TRAIL.test(masked.slice(end, lineEnd));
  if (!leadOk || !trailOk) return [start - (/[ \t]*$/.exec(masked.slice(lineStart, start))?.[0].length ?? 0), end];
  let s = lineStart;
  const e = trailing ? lineEnd : end;
  // A label alone on the line above ("**Related:**") goes too.
  const prevStart = masked.lastIndexOf("\n", s - 2) + 1;
  if (s > 0 && LABEL_LINE.test(masked.slice(prevStart, s - 1))) s = prevStart;
  // Take the line break before the removed line(s), so no blank line is left behind.
  if (s > 0 && masked[s - 1] === "\n") s -= 1;
  return [s, e];
}

function findMarkers(text: string, final: boolean): Found[] {
  const masked = maskCode(text);
  const found: Found[] = [];
  OPEN.lastIndex = 0;
  for (let m = OPEN.exec(masked); m; m = OPEN.exec(masked)) {
    const bodyStart = m.index + m[0].length;
    let close = masked.indexOf("]]", bodyStart);
    let body: string | null = null;
    let end: number;
    if (close >= 0 && close - bodyStart <= RELATED_MAX_BODY) {
      body = text.slice(bodyStart, close);
      if (masked.slice(bodyStart, close).includes("[[")) {
        // Garbled ("[[" inside): hide up to the last "]]" on the closing line, list nothing.
        const nl = masked.indexOf("\n", close);
        close = masked.lastIndexOf("]]", nl < 0 ? masked.length : nl);
        body = null;
      }
      end = close + 2;
    } else if (masked.length - bodyStart <= RELATED_MAX_BODY) {
      end = masked.length; // unclosed at the end (cut off, or still streaming): hide to the end
    } else {
      const nl = masked.indexOf("\n", bodyStart);
      end = nl < 0 ? masked.length : nl; // unclosed in the middle of a long reply: hide the rest of its line
    }
    const [s, e] = widen(masked, m.index, end, true);
    found.push({ start: s, end: e, body });
    OPEN.lastIndex = end;
  }
  const tail = PARTIAL_END.exec(masked) ?? (final ? null : LONE_BRACKET_END.exec(masked));
  if (tail && !found.some((f) => f.end >= masked.length)) {
    const [s] = widen(masked, tail.index, masked.length, false);
    found.push({ start: s, end: masked.length, body: null });
  }
  return found;
}

function cut(text: string, found: Found[]): string {
  if (!found.length) return text;
  let out = "";
  let at = 0;
  for (const f of [...found].sort((x, y) => x.start - y.start)) {
    if (f.start < at) { at = Math.max(at, f.end); continue; }
    out += text.slice(at, f.start);
    at = f.end;
  }
  return out + text.slice(at);
}

/**
 * Hide Related markers outside code. While streaming (`final` false) this also hides an unfinished marker at the end,
 * down to a single trailing "[". On final text a lone trailing "[" is ordinary text and is kept.
 */
export function hideRelatedMarkers(text: string, final = false): string {
  return cut(text, findMarkers(text, final));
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
  const found = findMarkers(text, true);
  const body = [...found].reverse().find((f) => f.body !== null)?.body ?? null;
  // Only the last complete marker counts; if the last one is garbled or unclosed, there is no list.
  const last = found.at(-1);
  const questions: string[] = [];
  if (body !== null && last?.body === body) {
    const seen = new Set<string>();
    // Questions are separated by "|"; a body without any "|" lists one question per line (bullets are tidied away).
    for (const part of body.split(body.includes("|") ? "|" : /\r?\n/)) {
      const q = tidyQuestion(part);
      if (!q || seen.has(q.toLowerCase())) continue;
      seen.add(q.toLowerCase());
      questions.push(q);
      if (questions.length === RELATED_MAX) break;
    }
  }
  return { clean: cut(text, found).trim(), questions };
}

/** The canonical marker line for a list of questions ("" when there are none). */
export const relatedMarker = (questions: string[]): string => (questions.length ? `[[related: ${questions.join(" | ")}]]` : "");
