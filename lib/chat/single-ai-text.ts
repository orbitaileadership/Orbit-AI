// #146 PR 10: what the screen says when the server refuses a separate-AI request (lib/single-ai.ts). Browser-safe:
// no settings are read here.
export const SINGLE_AI_OFF = "single_ai_chats_off";

/** A send that reached the server from an old chat, a stale tab or a course launch. Nothing was sent or charged. */
export const SINGLE_AI_OFF_TEXT = "This older chat is read-only now, so your message wasn’t sent and nothing was charged. Start a new chat in Orbit to keep going.";
/** The read-only line in an old chat, with the AI that wrote it (or none for an unknown app). */
export const olderChatText = (app?: string) => app ? `This is an older ${app} chat. It’s read-only now.` : "This is an older chat. It’s read-only now.";
export const NEW_ORBIT_CHAT_TEXT = "New chat in Orbit";

/** The error text for a code, when it is the separate-AI refusal. */
export const singleAIRefusalText = (code: unknown) => (code === SINGLE_AI_OFF ? SINGLE_AI_OFF_TEXT : null);
