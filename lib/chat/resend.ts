// What "Try again" does after a send in the four chats failed (#145 CHAT-2).
//
// The server saves the question (and, in a new chat, the chat itself) before it streams its first `meta` event.
// So `meta` is the proof that the question was saved. Before it, the question may or may not be on the server, and
// regenerating the "last saved question" could answer an older question or delete a good answer.

/** How to try again: regenerate the saved question, send the question again as a new turn, reload the chat first to
 * see whether the question was saved, or nothing safe to do automatically. */
export type RetryPlan = "regenerate" | "resend" | "check" | "unknown";

export function retryPlan(state: {
  /** The server's `meta` event arrived: the question is saved. */
  accepted: boolean;
  /** A streaming response started, then broke before `meta` (the server may have saved the question). */
  streamStarted: boolean;
  /** The chat's id, if the chat exists on the server (an open chat, or an id sent back with an error). */
  conversationId?: string | null;
}): RetryPlan {
  if (state.accepted) return "regenerate";
  if (state.conversationId) return "check";
  // A new chat with no id: either nothing reached the server, or it answered with an error before saving anything.
  // Only a stream that broke before its first event leaves a new chat that may exist under an id we never got.
  return state.streamStarted ? "unknown" : "resend";
}

type SavedMessage = { role: string; content?: string | null; status?: string; attachments?: { id: string }[] | null };

/** After reloading the chat for a "check" plan: was this question saved without an answer? Then regenerate it.
 * Otherwise (the chat ends with a complete answer, or with a different question) send it again as a new turn. */
export function savedQuestionPlan(saved: SavedMessage[], question: { content: string; attachmentIds: string[] }): "regenerate" | "resend" {
  const lastUser = saved.map((m) => m.role).lastIndexOf("user");
  if (lastUser < 0) return "resend";
  if (saved.slice(lastUser + 1).some((m) => m.role === "assistant" && m.status === "complete")) return "resend";
  const m = saved[lastUser];
  const ids = (m.attachments ?? []).map((a) => a.id).sort().join(",");
  const sameText = (m.content ?? "").trim() === question.content.trim();
  return sameText && ids === [...question.attachmentIds].sort().join(",") ? "regenerate" : "resend";
}

/** The send may or may not have been saved. In an open chat Try again checks first; for a new chat with no id the app
 * reloads the Chats list (the saved chat appears there if it exists) and offers no Try again. */
function maybeSavedText(lead: string, conversationId?: string | null): string {
  return conversationId
    ? `${lead} Your message may have been saved. Try again: it checks first, so it won’t be sent twice.`
    : `${lead} Your message may have been saved, so your Chats list is being reloaded. If the chat is there, open it instead of sending again.`;
}

/** The error under a reply whose send failed with no answer from the server (a thrown fetch or a broken stream). */
export function lostConnectionText(state: { accepted: boolean; streamStarted: boolean; conversationId?: string | null }): string {
  if (state.accepted) return "The connection dropped before the answer finished. Your question is saved, so Try again gets a new answer.";
  if (state.streamStarted) return maybeSavedText("The connection dropped while sending.", state.conversationId);
  return "You’re offline or the connection dropped. Your message wasn’t sent.";
}

/** history_unavailable (lib/chat/turn.ts): the chat's saved messages couldn't be read, so the server refused this
 * request before reserving or calling a model. Before `meta` (a new send, Try again or Edit) nothing was started or
 * charged. After it (a later round of a folder-tool reply, a Continue), the reply already started: part of it may be saved
 * (a first round that only asked for a file saves no text) and its earlier rounds may use allowance; only this step didn't run. */
export function historyUnavailableText(accepted: boolean): string {
  return accepted
    ? "Couldn't read this chat's earlier messages, so the next step of this answer didn't run and wasn't charged. Part of the answer may be saved, and its earlier steps may use allowance. Reopen the chat before trying again."
    : "Couldn't read this chat's earlier messages, so this answer wasn't started and nothing was charged for it. Your chat is saved; try again shortly.";
}

/** The error for a refused /api/chat response. A coded refusal keeps its own text (`coded`). One with no code (an
 * HTML 500, a proxy error) before `meta` makes no "saved" claim either way. */
export function refusalText(code: string | undefined, state: { accepted: boolean; conversationId?: string | null }, coded: (code: string) => string): string {
  if (code === "history_unavailable") return historyUnavailableText(state.accepted);
  if (code) return coded(code);
  if (state.accepted) return coded("unknown");
  return maybeSavedText("Something went wrong before the reply started.", state.conversationId);
}
