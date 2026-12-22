import { singleAIChatsAvailable } from "@/config/orbit";
import { SINGLE_AI_OFF } from "@/lib/chat/single-ai-text";

/**
 * #146 PR 10: the server's refusal of a new separate-AI request while SINGLE_AI_CHATS_ENABLED is off (config/orbit.ts).
 * Routes call it right after the sign-in check, before reading any chat, counting a rate limit, reserving budget or
 * calling an AI, so it never shows whether a chat exists. Nothing is logged.
 */
export function singleAIRefusal(): Response | null {
  return singleAIChatsAvailable() ? null : Response.json({ error: SINGLE_AI_OFF }, { status: 403 });
}
