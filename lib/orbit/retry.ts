// #146 PR 8c: Try again, Regenerate and Edit on an Orbit answer (docs/reviews/feature-146-orbit-only-8c.md, D3 and items
// 36, 58 and 60–65). Pure and client-safe: what a retry request says, which saved message the screen names, and when
// the controls show. The server's checks against saved rows are in lib/orbit/retry-target.ts.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** The saved message a retry replaces: the newest reply, or (when the turn saved no reply) the newest question. */
export type RetryTarget = Readonly<{ replyId: string }> | Readonly<{ questionId: string }>;
export type RetryRequest = Readonly<{ target: RetryTarget; edit: boolean }>;

/**
 * Pure: the retry part of a POST /api/orbit body. null = not a retry. "bad" = malformed (refused with 400 before any
 * read, lease or charge): `retry` must be an object naming exactly one replyId or questionId (a UUID), and `edit` a
 * boolean that only comes with `retry`.
 */
export function parseRetryRequest(body: { retry?: unknown; edit?: unknown }): RetryRequest | null | "bad" {
  if (body.retry === undefined) return body.edit === undefined ? null : "bad";
  if (body.edit !== undefined && typeof body.edit !== "boolean") return "bad";
  const r = body.retry;
  if (!r || typeof r !== "object" || Array.isArray(r)) return "bad";
  const keys = Object.keys(r);
  if (keys.length !== 1) return "bad";
  const value = (r as Record<string, unknown>)[keys[0]];
  if (!uuid(value)) return "bad";
  if (keys[0] === "replyId") return { target: { replyId: value }, edit: body.edit === true };
  if (keys[0] === "questionId") return { target: { questionId: value }, edit: body.edit === true };
  return "bad";
}

type ShownMessage = { id: string; displayKey?: string; serverId?: string; role: "user" | "assistant"; status?: string; kind?: string; content: string };
/**
 * The ID the server saved a message under, or null if it hasn't said. A loaded message is a saved row (no displayKey);
 * one this page sent keeps its displayKey, and its saved ID comes from the stream (`serverId`).
 */
export const savedId = (m: ShownMessage) => m.serverId ?? (m.displayKey === undefined ? m.id : null);
/**
 * Pure: what Try again or Edit names for the newest turn on screen: the newest reply if the server saved one (its ID
 * came back), else its question (only once the server saved it). null = nothing safe to name, so no control.
 * `replySaved`: the reply's ID is the server's (a reloaded reply, or one the stream named).
 */
export function retryTargetFor(messages: readonly ShownMessage[], replySaved: (m: ShownMessage) => boolean): RetryTarget | null {
  const last = messages.at(-1);
  if (!last) return null;
  if (last.role === "assistant" && replySaved(last)) return { replyId: last.id };
  const question = last.role === "user" ? last : messages.at(-2);
  const id = question?.role === "user" ? savedId(question) : null;
  return id ? { questionId: id } : null;
}

/**
 * Pure (D3, D5, item 66): whether Try again (or Regenerate) shows under a reply. Only the newest reply, once it has
 * ended, never while a turn runs, never in a quiz chat, on an image reply, or on the course study set's own error
 * (which keeps its "Prepare retry"). The voice screen has none.
 */
export function retryOffered(i: { message: ShownMessage; last: boolean; quiz: boolean; busy: boolean; studyError: boolean }) {
  const m = i.message;
  return i.last && !i.busy && !i.quiz && !i.studyError && m.role === "assistant" && m.kind !== "image" && m.status !== "streaming";
}
/** Pure: Regenerate for a finished answer, Try again for one that didn't finish. */
export const retryLabel = (status: string | undefined) => (status === "complete" ? "Regenerate" : "Try again");

/** Pure (item 41): the edit box's own check, the same limit as the message box and the server (config/orbit.ts). */
export function editProblem(text: string, maxChars: number): "empty" | "too_long" | null {
  if (!text.trim()) return "empty";
  return text.length > maxChars ? "too_long" : null;
}

/**
 * Pure: the POST /api/orbit body for a retry or an edit. The server decides the path and the AI from the saved reply
 * (a tool reply stays on its AI with its tools; a plain reply votes again), so only the target, the new words for an
 * edit, the thinking level the student has chosen now (item 65) and the folder's name (the folder stays in the browser)
 * are sent. Never files, voice, Continue, a quiz start, a study mode or a search choice.
 */
export function orbitRetryBody(i: { conversationId: string; target: RetryTarget; edit?: string; thinkingLevel: string; folder?: string | null }) {
  return { conversationId: i.conversationId, retry: i.target, ...(i.edit !== undefined ? { edit: true, content: i.edit } : {}),
    ...(i.thinkingLevel === "auto" ? {} : { thinkingLevel: i.thinkingLevel }), ...(i.folder ? { folder: { name: i.folder } } : {}) };
}

/** What students read for a refused retry or edit (item 41). */
export const RETRY_TEXT = {
  stale: "This chat changed. Reload it to try again.",
  quiz: "Try again and Edit aren't available in quiz chats.",
  empty: "Type your question before saving.",
  tooLong: (chars: number) => `That's too long for one message (about ${chars.toLocaleString("en-US")} characters). Shorten it before saving.`,
  edit: "Edit",
  editLabel: "Edit your question",
  save: "Save and send",
  cancel: "Cancel",
  box: "Edit your question",
  trying: "Trying again…",
  // Try again on a turn that saved no reply: the screen can't tell which tools it used, so it is asked again without them.
  noTools: "Trying again without Run Python or the folder. Turn them on in Tools and send again if you need them.",
  // Tester round 3 (R3-1): starts a refusal that arrived while the student was in another chat.
  away: "While you were in another chat, your last request here didn't go through.",
} as const;

/**
 * Tester round 3 (R3-1): a request refused after the student opened another chat. Nothing on the other chat's screen
 * changes; the refusal (and the typed edit, or the typed message) is kept for the chat it was sent in and shown as
 * that chat's alert when it is open again. `edit`: the words to put back in the edit box; `draft`: in the message box.
 */
export type AwayRefusal = Readonly<{ text: string; usage: boolean; edit?: string; draft?: string }>;
/** Pure: the refusal kept for a chat, with a line saying it came while the student was in another chat. */
export function awayRefusal(i: { text: string; usage: boolean; edit?: string; draft?: string }): AwayRefusal {
  return { text: `${RETRY_TEXT.away} ${i.text}`, usage: i.usage, ...(i.edit !== undefined ? { edit: i.edit } : {}), ...(i.draft !== undefined ? { draft: i.draft } : {}) };
}
/** Takes (and forgets) the refusal kept for a chat, so it is shown once. */
export function takeAwayRefusal(kept: Map<string, AwayRefusal>, chat: string): AwayRefusal | null {
  const found = kept.get(chat) ?? null;
  kept.delete(chat);
  return found;
}
