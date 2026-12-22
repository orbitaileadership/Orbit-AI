// #146 PR 10: what the screen says when the server refuses a separate-AI request (lib/single-ai.ts). Browser-safe:
// no settings are read here.
export const SINGLE_AI_OFF = "single_ai_chats_off";

/** A send that reached the server from an old chat, a stale tab or a course launch. Nothing was sent or charged. */
export const SINGLE_AI_OFF_TEXT = "This older chat is read-only now, so your message wasn’t sent and nothing was charged. Start a new chat in Orbit to keep going.";
/** The read-only line in an old chat, with the AI that wrote it (or none for an unknown app). */
export const olderChatText = (app?: string) => app ? `This is an older ${app} chat. It’s read-only now.` : "This is an older chat. It’s read-only now.";
/** Fix round 1: the one way out of an old chat. It only shows Orbit again, as it was (its open chat, draft and files). */
export const BACK_TO_ORBIT_TEXT = "Back to Orbit";
/** Fix round 1: an old chat whose messages could not be read. It stays on screen with Try again (a read, no model call). */
export const OLDER_LOAD_FAILED_TEXT = "Couldn’t load this chat. Your chat is still saved.";

/** The error text for a code, when it is the separate-AI refusal. */
export const singleAIRefusalText = (code: unknown) => (code === SINGLE_AI_OFF ? SINGLE_AI_OFF_TEXT : null);
