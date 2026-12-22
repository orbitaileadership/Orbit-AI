import type { SupabaseClient } from "@supabase/supabase-js";
import { ORBIT } from "@/config/orbit";
import { isThinkingLevel } from "@/config/thinking";
import { isUuid, json } from "@/lib/api";
import { isToolDetails, readOrbitDetails, type ToolTurnDetails } from "./details";
import { editProblem, type RetryRequest } from "./retry";

// #146 PR 8c: the server side of Try again, Regenerate and Edit on an Orbit answer (D3; items 36, 60, 62 and 63).
// Every read is newest first and bounded, and filtered by the chat and the student (RLS behind it), so a chat longer
// than the database's 1,000-row reply still finds its newest question, and nothing before it is ever touched.

/** Rows read after the newest question: one reply normally; a failed adaptive turn can leave one more. */
const AFTER_ROWS = 20;

/** The saved turn a retry replaces: the newest question, and every reply after it (removed once the new answer is reserved). */
export type OrbitRetryTarget = Readonly<{
  questionId: string; questionSeq: number;
  // Kept so a failed delete puts an edited question back as it was.
  oldContent: string; oldWeb: unknown;
  replyIds: readonly string[];
  // The reply the request named (null when it named the question of a turn that saved no reply).
  reply: Readonly<{ id: string; modelId: string | null; status: string; tool: ToolTurnDetails | null }> | null;
  // Merge of #146 PR 8b: the privacy kinds ("app", "plugin", "folder") the replaced replies' saved details name, read
  // without the strict parse (like usedApps and usedFolder in app/api/orbit/route.ts), so the new reply keeps them and a
  // retry never turns an app, plugin or folder chat back into a plain one by deleting its only marked reply.
  privateKinds: readonly PrivateKind[];
}>;
export type PrivateKind = "app" | "plugin" | "folder";
const PRIVATE_KINDS: readonly string[] = ["app", "plugin", "folder"];
/** Raw: the privacy kinds a saved row's details name, whether or not they still parse. */
const privateKindsOf = (details: unknown): PrivateKind[] => {
  const tools = details && typeof details === "object" && !Array.isArray(details) ? (details as { tools?: unknown }).tools : undefined;
  return Array.isArray(tools) ? tools.filter((t): t is PrivateKind => typeof t === "string" && PRIVATE_KINDS.includes(t)) : [];
};

type QuestionRow = { id: string; seq: number; content: string | null; web_results: unknown; kind: string | null; status: string | null };
type AfterRow = { id: string; seq: number; role: string; status: string | null; kind: string | null; model_id: string | null; orbit_details: unknown };

/**
 * The newest question in this student's chat and the replies after it, checked against what the request names (item
 * 62): a replyId must be the chat's newest message and a text reply; a questionId must be the newest question, with no
 * finished reply after it. Anything else is "stale" (the chat changed since the screen loaded it). Read-only.
 */
export async function findRetryTarget(supabase: SupabaseClient, userId: string, conversationId: string, request: RetryRequest): Promise<OrbitRetryTarget | "stale" | "bad" | "load_failed"> {
  const q = await supabase.from("messages").select("id,seq,content,web_results,kind,status").eq("conversation_id", conversationId).eq("user_id", userId)
    .eq("role", "user").order("seq", { ascending: false }).limit(1).maybeSingle();
  if (q.error) return "load_failed";
  const question = q.data as QuestionRow | null;
  if (!question) return "stale";
  const after = await supabase.from("messages").select("id,seq,role,status,kind,model_id,orbit_details").eq("conversation_id", conversationId).eq("user_id", userId)
    .gt("seq", question.seq).order("seq", { ascending: true }).limit(AFTER_ROWS);
  if (after.error) return "load_failed";
  const rows = (after.data ?? []) as AfterRow[];
  if (rows.length >= AFTER_ROWS || rows.some(r => r.role !== "assistant")) return "stale";
  const newest = rows.at(-1);
  let reply: OrbitRetryTarget["reply"] = null;
  if ("replyId" in request.target) {
    if (!newest || newest.id !== request.target.replyId) return "stale";
    // An image reply keeps its own Try again (#146 PR 9a).
    if (newest.kind === "image") return "bad";
    const details = readOrbitDetails(newest.orbit_details);
    reply = { id: newest.id, modelId: newest.model_id, status: newest.status ?? "", tool: details && isToolDetails(details) ? details : null };
  } else {
    if (request.target.questionId !== question.id || rows.some(r => r.status === "complete")) return "stale";
  }
  // A created image's prompt isn't a question Orbit answers in text (#146 PR 9a).
  if ((question.kind ?? "text") !== "text") return "bad";
  const privateKinds = [...new Set(rows.flatMap(r => privateKindsOf(r.orbit_details)))];
  return { questionId: question.id, questionSeq: question.seq, oldContent: question.content ?? "", oldWeb: question.web_results ?? null, replyIds: rows.map(r => r.id), reply, privateKinds };
}

/**
 * Only once the new answer is reserved (item 36): rewrite an edited question (and its saved search, item 61), then
 * delete exactly the replies after it. Both are filtered by the chat and the student. If the delete fails, an edited
 * question is put back as it was, so the saved chat keeps its old question and reply; false tells the caller to give
 * the reservation back and refuse the turn.
 */
export async function replaceForRetry(supabase: SupabaseClient, userId: string, conversationId: string, target: OrbitRetryTarget,
  edit?: { content: string; web?: unknown }): Promise<boolean> {
  if (edit) {
    const saved = await supabase.from("messages").update({ content: edit.content, ...(edit.web !== undefined ? { web_results: edit.web } : {}) })
      .eq("id", target.questionId).eq("conversation_id", conversationId).eq("user_id", userId).select("id").maybeSingle();
    if (saved.error || !saved.data) return false;
  }
  if (!target.replyIds.length) return true;
  const removed = await supabase.from("messages").delete().in("id", [...target.replyIds]).eq("conversation_id", conversationId).eq("user_id", userId).eq("role", "assistant");
  if (!removed.error) return true;
  if (edit) {
    // Review round 1 (suggestion 1): if the old words can't be put back either, say so in the log (IDs and codes only,
    // never the question). The turn is refused either way.
    const restored = await supabase.from("messages").update({ content: target.oldContent, ...(edit.web !== undefined ? { web_results: target.oldWeb } : {}) })
      .eq("id", target.questionId).eq("conversation_id", conversationId).eq("user_id", userId).select("id").maybeSingle();
    if (restored.error || !restored.data) console.error("[orbit] retry edit not restored", { conversationId, questionId: target.questionId, code: restored.error?.code ?? "no_row" });
  }
  return false;
}

/** A checked retry or edit: the chat, the saved turn it replaces, and whether the question's words change. */
export type OrbitRetry = Readonly<{ conversationId: string; target: OrbitRetryTarget; edit: boolean }>;
type Body = Record<string, unknown>;
const refuse = (error: string, status: number) => json({ error, tool: true }, status);

/**
 * D3 (items 36, 62, 65): a retry or edit of the newest Orbit turn, from app/api/orbit/route.ts POST. Refused before any
 * lease or charge when it carries anything a retry doesn't (files, voice, Continue, a quiz start, a course, a mode, a
 * search or Python choice: the saved reply decides those), when an edit's words are empty or too long, in another
 * student's chat (404), in a quiz chat (D5), or when it doesn't name the chat's newest turn (stale). Returns the saved
 * question's request: the question (or the edit's words), the thinking level chosen now, and, for a tool reply, its
 * search and Python as it ran them. `folderName`: the route's parse of body.folder (undefined = malformed).
 */
export async function prepareRetry(supabase: SupabaseClient, userId: string, body: Body, request: RetryRequest, folderName: string | null | undefined): Promise<Response | { body: Body; retry: OrbitRetry }> {
  const bad = () => refuse("bad_request", 400);
  if (!isUuid(body.conversationId) || body.attachmentIds !== undefined || body.voice !== undefined || body.continueReply !== undefined || body.startQuiz !== undefined ||
    body.projectId !== undefined || body.courseOnly !== undefined || body.web !== undefined || body.code !== undefined || body.mode !== undefined ||
    // Merge of #146 PR 8b: nor plugins, @mentions or files from Add from apps (the saved reply decides the plugins).
    body.plugins !== undefined || body.mentions !== undefined || body.appFiles !== undefined ||
    (body.thinkingLevel !== undefined && !isThinkingLevel(body.thinkingLevel)) || folderName === undefined) return bad();
  let content: string | undefined;
  if (request.edit) {
    if (typeof body.content !== "string") return bad();
    content = body.content.trim();
    const problem = editProblem(content, ORBIT.messageChars);
    if (problem) return problem === "empty" ? bad() : refuse("context_too_large", 413);
  } else if (body.content !== undefined) return bad();
  const owned = await supabase.from("conversations").select("id,mode").eq("id", body.conversationId).eq("user_id", userId).eq("orbit_mode", true).maybeSingle();
  if (owned.error) return refuse("load_failed", 500);
  if (!owned.data) return refuse("not_found", 404);
  // D5: a quiz reply's results are already counted in quiz_state, so a retry would count them twice.
  if (owned.data.mode === "quiz") return refuse("orbit_retry_quiz", 409);
  const target = await findRetryTarget(supabase, userId, body.conversationId, request);
  if (target === "load_failed") return refuse("load_failed", 500);
  if (target === "bad") return bad();
  if (target === "stale") return refuse("orbit_retry_stale", 409);
  const tool = target.reply?.tool ?? null;
  // A folder reply runs again only with the folder (its name; the folder stays in the browser), never without it.
  if (tool && tool.tools.includes("folder") !== (folderName !== null)) return refuse("orbit_retry_folder", 409);
  if (!tool && folderName !== null) return bad();
  // Review round 5 (problem 1): a retry or edit asks for a search only when the replaced question had its own (saved on
  // it), or asked for one that couldn't run (unavailable, or no room in its $0.15). A reply that only reused an earlier
  // question's search (a Continue, or a follow-up) also saves "web_search" in its tools; it reuses it again, with no new
  // Tavily call, and a course-only chat's follow-up is never refused for asking to search.
  const web = tool ? Boolean(target.oldWeb) || tool.search === "unavailable" || tool.search === "skipped" : !target.reply && Boolean(target.oldWeb);
  return { retry: { conversationId: body.conversationId, target, edit: request.edit }, body: { conversationId: body.conversationId, content: content ?? target.oldContent,
    ...(body.thinkingLevel !== undefined ? { thinkingLevel: body.thinkingLevel } : {}), ...(web ? { web: true } : {}),
    ...(tool?.tools.includes("run_python") ? { code: true } : {}), ...(folderName ? { folder: { name: folderName } } : {}),
    // Merge of #146 PR 8b: a plugin reply runs again with its saved plugins (checked again by the route, never from the
    // browser), and the student's skills come with the retry as with any send (the route checks them too).
    ...(tool?.plugins?.length ? { plugins: [...tool.plugins] } : {}), ...(body.skills !== undefined ? { skills: body.skills } : {}) } };
}

/** Under the lease: a 409 if the retry's turn is no longer the chat's newest (another turn or retry ran meanwhile). */
export async function retryStale(supabase: SupabaseClient, userId: string, retry: OrbitRetry): Promise<Response | null> {
  const request: RetryRequest = { target: retry.target.reply ? { replyId: retry.target.reply.id } : { questionId: retry.target.questionId }, edit: retry.edit };
  const now = await findRetryTarget(supabase, userId, retry.conversationId, request).catch(() => "load_failed" as const);
  if (now === "load_failed") return refuse("load_failed", 500);
  if (typeof now === "string" || now.questionId !== retry.target.questionId || now.replyIds.join() !== retry.target.replyIds.join()) return refuse("orbit_retry_stale", 409);
  return null;
}
