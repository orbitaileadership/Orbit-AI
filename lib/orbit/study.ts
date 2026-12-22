import type { SupabaseClient } from "@supabase/supabase-js";
import { isUuid, json } from "@/lib/api";
import { MODE_PROMPTS, STUDY_MODES, type StudyMode } from "@/lib/chat/context";

// #146 PR 8c: study modes in Orbit (D1, D2; item 34). Explain, Hints only and Chat ride whatever path the question takes
// anyway; Quiz me makes the chat a quiz chat (conversations.mode = "quiz"), which keeps the plain path and its quiz rules.

/** Pure: the request's study mode. undefined = not sent (the chat keeps its mode); null = not one of STUDY_MODES (400). */
export function parseStudyMode(value: unknown): StudyMode | null | undefined {
  if (value === undefined) return undefined;
  return typeof value === "string" && (STUDY_MODES as string[]).includes(value) ? (value as StudyMode) : null;
}

/**
 * Pure: the fixed study-mode text the plain path adds for the lead (voting) and the adaptive answer, from MODE_PROMPTS
 * (lib/chat/context.ts), never from the browser. "chat" adds nothing, so a plain question is exactly as before. A quiz
 * chat already has its own quiz instructions on that path, so Quiz me adds nothing here either (its chats are unchanged).
 */
export const plainModePrompt = (mode: string | null | undefined) => (mode === "explain" || mode === "hints" ? MODE_PROMPTS[mode] : "");

/** The chat a mode change is checked against (owner-checked by the caller). */
export type ModeChat = Readonly<{ mode: string; study_config: unknown; course_only: boolean | null }>;

/**
 * Pure (D2): why this mode can't be used here, or null. A course quiz chat (study_config set) keeps its mode. Quiz me is
 * refused in a chat with files, one that has used the folder, or a course-only chat (saved, or on this message), and with
 * files, Run Python, the folder, voice or Only my course material on the same message: a quiz chat takes the four-AI
 * plain path, so private content would go to every AI company, and memories would be saved from a folder chat.
 */
export function modeRefusal(mode: StudyMode, chat: ModeChat | null, i: { chatFiles: boolean; folderUsed: boolean; newFiles: boolean; courseOnly: boolean | undefined; tools: boolean; voice: boolean }):
  "orbit_mode_locked" | "orbit_quiz_private" | "tools_quiz_chat" | "voice_quiz_chat" | "course_only_quiz" | null {
  if (chat && chat.study_config != null && chat.mode !== mode) return "orbit_mode_locked";
  if (mode !== "quiz") return null;
  if (i.voice) return "voice_quiz_chat";
  if (i.tools) return "tools_quiz_chat";
  if (i.courseOnly === true) return "course_only_quiz";
  // Already a quiz chat: its own rules apply, as before (text files on the plain quiz path).
  if (chat?.mode === "quiz") return null;
  if (i.newFiles || i.chatFiles || i.folderUsed || (chat?.course_only === true && i.courseOnly !== false)) return "orbit_quiz_private";
  return null;
}

/**
 * D2 (item 34), from app/api/orbit/route.ts POST: a study mode for this student's own Orbit chat (or a new one). A
 * course quiz chat keeps its mode; Quiz me is refused where the plain quiz path would send private content to every AI
 * company. Before any write, lease or charge; nothing is saved here (the mode is saved with the question).
 * `usedFolder`: the route's saved-details check for a chat that has used the folder.
 */
export async function checkStudyMode(supabase: SupabaseClient, userId: string, body: Record<string, unknown>, mode: StudyMode,
  usedFolder: (conversationId: string) => Promise<boolean | "load_failed">): Promise<Response | null> {
  let chat: ModeChat | null = null, chatFiles = false, folderUsed = false;
  if (isUuid(body.conversationId)) {
    const owned = await supabase.from("conversations").select("id,mode,study_config,course_only").eq("id", body.conversationId).eq("user_id", userId).eq("orbit_mode", true).maybeSingle();
    if (owned.error) return json({ error: "load_failed", tool: true }, 500);
    if (!owned.data) return json({ error: "not_found", tool: true }, 404);
    chat = owned.data;
    if (mode === "quiz" && owned.data.mode !== "quiz") {
      const [has, used] = await Promise.all([supabase.from("files").select("id").eq("conversation_id", body.conversationId).eq("user_id", userId).limit(1), usedFolder(body.conversationId)]);
      if (has.error || used === "load_failed") return json({ error: "load_failed", tool: true }, 500);
      chatFiles = (has.data ?? []).length > 0; folderUsed = used;
    }
  }
  const code = modeRefusal(mode, chat, { chatFiles, folderUsed, newFiles: Array.isArray(body.attachmentIds) && body.attachmentIds.length > 0,
    courseOnly: typeof body.courseOnly === "boolean" ? body.courseOnly : undefined, tools: body.code === true || (body.folder !== undefined && body.folder !== null), voice: body.voice === true });
  if (!code) return null;
  return json({ error: code, tool: true }, code === "tools_quiz_chat" || code === "course_only_quiz" ? 400 : 409);
}
