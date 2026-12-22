import { claimStudyStart,checkStudyContinuation,loadStudyInstructions } from "@/lib/courses/study-start";
import { isImageReply, withImageMarker } from "@/lib/orbit/image-marker";
import { parseStudyCards } from "@/lib/courses/quiz";
import { normalizeQuizOutput,hasInteractiveStudySet,STUDY_WIDGET_ERROR_TEXT } from "@/lib/courses/quiz-output";
import { failureState } from "@/lib/billing/outcome";
import { conversationScope } from "@/lib/courses/conversation-scope";
import { courseContext } from "@/lib/courses/context";
import { RESPONSE_QUALITY_VERSION } from "@/config/quality";
import { fitToolContext } from "@/lib/chat/tool-context";
import { CONTEXT } from "@/config/context";
import { trackEvent } from "@/lib/analytics/events";
import { usageContext } from '@/lib/analytics/context';
import { retrieveRelevant } from "@/lib/chat/retrieval";
import { readAllMessages } from "@/lib/chat/history-pages";
import { randomUUID, createHash } from "node:crypto";
import { FOLDER_ACCESS, PDF_INPUT } from "@/config/models";
import { dbError, isUuid, json, type requireAppUser } from "@/lib/api";
import { youtubeLinks } from "@/lib/connectors/youtube";
import { isProviderDisabled, overRateLimit, reserve, settle } from "@/lib/billing/budget";
import { buildEconomicContext, economicInputBudget, costMicros, estimateTokens, maxOutputFor, reservationMicros, STUDY_MODES, systemPrompt, type StudyMode } from "@/lib/chat/context";
import { citedSources, FOLLOW_UP_LOOKBACK, gatherMaterial, grounding, IMAGE_TOKENS, imagesLeftOutNote, loadImages, MAX_IMAGES, PAGE_TOKENS, stripInventedCitations, type Source } from "@/lib/chat/material";
import { SUMMARY_TOKENS, updateSummary } from "@/lib/chat/summary";
import { SEARCH_TOOLS, SEARCH_PROMPT, requestedSearch } from "@/lib/search/tools";
import { WEB_SEARCH } from "@/config/search";
import { domainOf, searchKey, searchQuery, webSearch, type WebResult } from "@/lib/search/web";
import { applyResults, mergeQuiz, parseQuiz, quizContext, type QuizState } from "@/lib/chat/quiz";
import { hideRelatedMarkers, parseRelated, relatedMarker } from "@/lib/chat/related";
import { ADAPTERS, apiKeyFor, liveFor } from "@/lib/providers";
import { ProviderError, type ChatTurn, type StreamEvent, type ToolCall, type Usage, type FinishReason, type StreamArgs } from "@/lib/providers/types";
import { FOLDER_TOOLS, folderPrompt, MAX_CALLS_PER_STEP, MAX_TOOL_STEPS } from "@/lib/folder/tools";
import { CODE_TOOLS, codePrompt } from "@/lib/code/tools";
import { isPluginId, pluginPrompt, pluginTools, type PluginId } from "@/lib/plugins/catalog";
import { skillsPrompt } from "@/lib/plugins/skills";
import { loadPersonal, relevantMemories, parseRemember, personalPrompt, saveMemories, type Memory } from "@/lib/profile/personal";
import { toolLog, type Step } from "@/lib/folder/run";
import type { ThinkingLevel } from "@/config/thinking";
import { ORBIT_TOOLS } from "@/config/orbit";
import { type PagesRead, type SearchState, type ToolFinishReason, type ToolKind, type ToolNotice, type ToolTurnDetails, type WaitingCallName } from "@/lib/orbit/details";
import { orbitWithheldNote } from "@/lib/orbit/plugins";
import { answerFits, checkCall, largestInput, lookupBoundMicros, readTurnSpend, SEARCH_MICROS, TOOL_TURN_MAX_CALLS, SEARCH_RESULT_TOKENS, summaryBoundMicros, ToolBudgetError, type TurnSpend } from "@/lib/orbit/tool-budget";
import { replaceForRetry, type OrbitRetryTarget } from "@/lib/orbit/retry-target";

import type { ModelOption, ProviderId } from "@/config/models";

// The chat engine (#146 PR 6, docs/ORBIT_TOOLS_PLAN.md section 3): one turn after sign-in and request checks.
// Moved unchanged from app/api/chat/route.ts: conversation → ownership → gates → context (+ course material, images,
// summary) → reserve → stream → reconcile → save. The route keeps sign-in, request checks and "a chat uses its own AI".
/** Short, opaque cache scope per chat. OpenAI rejects prompt_cache_key values over 64 characters (two UUIDs are 79). */
const cacheKeyFor = (userId: string, conversationId: string) =>
  `orbit-${createHash("sha256").update(`${userId}:${conversationId}`).digest("base64url").slice(0, 32)}`;
export const VOICE_MAX_OUTPUT = 1_200; // spoken answers are short; a smaller cap also means a smaller reservation

export type ChatTurnBody = {
  provider?: unknown; homeProvider?: unknown; modelId?: unknown; content?: unknown; conversationId?: unknown; projectId?: unknown; retry?: unknown;
  attachmentIds?: unknown; mode?: unknown; courseOnly?: unknown; folder?: unknown; run?: unknown; web?: unknown; code?: unknown; voice?: unknown;
  plugins?: unknown; skills?: unknown; mentions?: unknown; startQuiz?: unknown;
};
type Row = { id: string; seq: number; role: "user" | "assistant"; content: string; status: string; kind: string; attachment_ids: string[] | null; model_id: string | null };
type AppUser = Exclude<Awaited<ReturnType<typeof requireAppUser>>, { error: Response }>;

/** What the route checked and parsed from the request. */
export type ChatTurnInput = {
  body: ChatTurnBody; startedAt: number; provider: ProviderId; homeProvider: ProviderId; model: ModelOption; retry: boolean; edit: boolean;
  folderName: string | null; run: { replyId: string; steps: Step[] } | null; content: string; attachmentIds: string[];
  // #146 PR 8c: an Orbit retry or edit names the turn it replaces, found by app/api/orbit/route.ts newest first and
  // bounded (lib/orbit/retry-target.ts), never from this engine's oldest-first read. Orbit only.
  orbitRetry?: OrbitRetryTarget;
};
/**
 * How a caller runs the engine. The four chats pass CHAT_POLICY, which changes nothing.
 * Orbit's tool turns (#146 PR 6, app/api/orbit/route.ts) pass an OrbitToolPolicy: the student's thinking level,
 * Orbit's 4,000-token answer cap, the turn's $0.15 and 8-call check (lib/orbit/tool-budget.ts), one deadline for the
 * whole request, Orbit's memory rule, and how to save the Orbit reply (orbit-tools-v1 details). The one AI the server
 * chose arrives as input.model.
 */
export type OrbitToolPolicy = Readonly<{
  kind: "orbit";
  thinkingLevel?: ThinkingLevel;
  maxOutputTokens: number;
  deadline: number; // ms since epoch; shared by search, summary and answer
  afterStream: () => Promise<void>; // gives back the student's Orbit lease once the reply is saved and settled
  systemNote?: string; // an instruction for the AI in the system prompt, never saved (Continue, review round 2)
  title?: string; // #146 PR 7a: a new chat's title when the question is empty (files only): the first file's name
  // #146 PR 7b (review round 1): a course-only turn's scanned course files (no searchable text). Any whose pages aren't
  // sent this time is named to the AI as not read, and the reply gets the course_scan_unread notice.
  courseScans?: readonly Readonly<{ id: string; name: string }>[];
  // #146 PR 8a: the route checked this tool round (app/api/orbit/route.ts toolRound): the student's own chat, the
  // newest reply still waiting, and results for exactly the calls it asked for. An Orbit run without it is refused.
  roundChecked?: true;
  // #146 PR 8a: this chat has used the student's folder (saved Orbit details), so no memory is saved from it.
  // #146 PR 8b: also a chat that has used a plugin or files from Add from apps.
  folderChat?: boolean;
  // #146 PR 8b (D5): this turn's files came from Add from apps: saved as an app use (tools: ["app"]), no memory saved.
  appFiles?: true;
  // #146 PR 8b fix round 4: a tool round's saved reply already names these privacy kinds (app, plugin, folder). The
  // round's saved tools keep every one, so a later round never turns an app or plugin chat back into a plain one.
  keepKinds?: readonly ("app" | "plugin" | "folder")[];
}>;
export type ChatTurnPolicy = { readonly kind: "chat" } | OrbitToolPolicy;
export const CHAT_POLICY: ChatTurnPolicy = Object.freeze({ kind: "chat" });
/**
 * #146 PR 8b fix round 4: saved on an Orbit question whose files came from Add from apps. Not a reply's details (it
 * doesn't parse as any), only the raw `tools` that app/api/orbit/route.ts usedApps looks for, so the chat stays private.
 */
export const APP_FILES_MARKER = Object.freeze({ tools: Object.freeze(["app"]) });

const uuidFrom = (seed: string) => {
  const hex = createHash("sha256").update(seed).digest("hex").slice(0, 32);
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
};
/** A round's ledger ID comes from the reply ID and round number, so the ledger refuses a replayed round. */
export const roundRequestId = (replyId: string, round: number) => uuidFrom(`orbit-tool-round:${replyId}:${round}`);
/** The browser must send back exactly the calls the AI asked for: same IDs, names and arguments. */
export const callHash = (call: Pick<ToolCall, "name" | "args">) => createHash("sha256").update(JSON.stringify([call.name, call.args ?? {}])).digest("hex");
/**
 * #146 PR 8a: a hash of tool rounds already checked (their text, calls and results, as parsed by parseSteps). A waiting
 * Orbit reply saves it, so the next round's earlier steps must be exactly what the server already accepted.
 */
export const stepsHash = (steps: readonly Step[]) => createHash("sha256").update(JSON.stringify(steps.map((s) => [s.text,
  s.calls.map((c) => [c.id, c.name, c.args ?? {}, callMeta(c)]), s.results.map((r) => [r.id, r.name, r.output, r.status])]))).digest("hex");
/** A call's provider data as lib/folder/run.ts parseSteps reads it back from the browser (the same cut and shape). */
const callMeta = (c: Pick<ToolCall, "meta">) => c.meta ? [typeof c.meta.thoughtSignature === "string" ? c.meta.thoughtSignature.slice(0, 20_000) : null, c.meta.providerId === true] : null;
/**
 * #146 PR 8a (review round 1, problem 1): a hash of what a round streamed with its tool_calls event: its text (exactly as
 * sent, `text`) and its calls' provider data. A waiting reply saves it (textHash), and the next round's latest step must
 * match it, so the browser can't change what the AI said (or its length) before it goes back to the AI.
 */
export const roundTextHash = (text: string, calls: readonly Pick<ToolCall, "meta">[]) => createHash("sha256").update(JSON.stringify([text, calls.map(callMeta)])).digest("hex");

export async function runChatTurn({ user, supabase, request, input, policy }: {
  user: AppUser["user"]; supabase: AppUser["supabase"]; request: Request; input: ChatTurnInput; policy: ChatTurnPolicy;
}): Promise<Response> {
  const orbit = policy.kind === "orbit" ? policy : null;
  if (!orbit) return chatTurn({ user, supabase, request, input, orbit });
  let response: Response;
  try { response = await chatTurn({ user, supabase, request, input, orbit }); }
  catch (error) { await orbit.afterStream(); throw error; }
  // A streamed reply gives the lease back itself, once it is saved and settled. Any other answer ends here.
  if (!(response.headers.get("Content-Type") ?? "").includes("ndjson")) await orbit.afterStream();
  return response;
}

async function chatTurn({ user, supabase, request, input, orbit }: {
  user: AppUser["user"]; supabase: AppUser["supabase"]; request: Request; input: ChatTurnInput; orbit: OrbitToolPolicy | null;
}): Promise<Response> {
  const { body, startedAt, provider, homeProvider, model, retry, edit, folderName, run, content, attachmentIds } = input;
  // An Orbit tool round (#146 PR 8a) continues only after app/api/orbit/route.ts has checked it (roundChecked). Any
  // other Orbit run is refused before any read, write or reservation.
  if (orbit && run && !orbit.roundChecked) return json({ error: "bad_request" }, 400);
  // Orbit: one deadline for this whole request (search, summary and answer), leaving time to save and settle.
  const deadline = orbit ? AbortSignal.timeout(Math.max(1, orbit.deadline - Date.now())) : null;
  const orbitNotices: ToolNotice[] = [];
  let searchState: SearchState | undefined;
  // ---- conversation (RLS: only the user's own rows are visible or writable)
  let conversation: { id: string; title: string; provider: string; project_id: string | null; section_folder_id: string | null; section_unavailable: boolean; mode: string; study_config: unknown | null; course_only: boolean; summary: string | null; summary_upto: number | null };
  const convCols = "id, title, provider, project_id, section_folder_id, section_unavailable, mode, study_config, course_only, summary, summary_upto, orbit_mode";
  if (isUuid(body.conversationId)) {
    // The owner filter backs up RLS, as the reads of this chat's messages below rely on this check.
    const { data, error } = await supabase.from("conversations").select(convCols).eq("id", body.conversationId).eq("user_id", user.id).maybeSingle();
    if (error) return dbError(error, "load_failed");
    if (!data) return json({ error: "not_found" }, 404);
    if (!orbit && data.orbit_mode) return json({ error: "bad_request" }, 400); // Orbit chats always use the voting endpoint.
    if (orbit && !data.orbit_mode) return json({ error: "not_found" }, 404); // Orbit's tool turns only continue Orbit chats.
    // Conversation owner/app is stable for the sidebar; generation provider may change explicitly.
    conversation = data;
  } else {
    if (retry) return json({ error: "bad_request" }, 400);
    const projectId = isUuid(body.projectId) ? body.projectId : null;
    // #161, carried over from app/api/chat/route.ts: another student's folder (or a missing one) is "not found",
    // before anything is written or reserved. Orbit checks its course in app/api/orbit/route.ts before this runs.
    if (projectId && !orbit) {
      const owned = await supabase.from("projects").select("id").eq("id", projectId).eq("user_id", user.id).maybeSingle();
      if (owned.error) return dbError(owned.error, "load_failed");
      if (!owned.data) return json({ error: "not_found" }, 404);
    }
    const { data, error } = await supabase
      .from("conversations")
      .insert({ user_id: user.id, provider:orbit ? "openai" : homeProvider, model_id: model.id, title: (content || orbit?.title || "Files").slice(0, 60), project_id: projectId, ...(orbit ? { orbit_mode: true } : {}) })
      .select(convCols)
      .single();
    if (error || !data) return dbError(error, "save_failed");
    conversation = data;
    await trackEvent(user.id,"conversation_created",{modelId:model.id,provider,live:liveFor(provider)},conversation.id,`conversation:${conversation.id}`);
  }

  let contextProjectId: string | null;
  try { contextProjectId = await conversationScope(supabase, user.id, conversation); }
  catch { return json({ error: "section_unavailable" }, 409); }
  let activeStudyInstructions:Awaited<ReturnType<typeof loadStudyInstructions>>=null;
  if(body.startQuiz===true||conversation.mode==="quiz"&&conversation.study_config!=null){
    const prior=await supabase.from("messages").select("role,status").eq("conversation_id",conversation.id).eq("user_id",user.id);
    if(prior.error)return dbError(prior.error,"load_failed");
    const delivered=(prior.data??[]).some(m=>m.role==="assistant"&&m.status==="complete");
    const initialRetry=retry&&(prior.data??[]).filter(m=>m.role==="user").length===1;
    if(body.startQuiz===true||!delivered||initialRetry){
      activeStudyInstructions=await loadStudyInstructions(supabase,user.id,conversation.id);
      if(!activeStudyInstructions)return json({error:"invalid_quiz"},409);
    }
  }
  if(body.startQuiz===true||conversation.mode==="quiz"){const error=await (body.startQuiz===true?claimStudyStart:checkStudyContinuation)(supabase,user.id,conversation.id);if(error)return json({error},409);}
  // Study mode and "only use my course material" stick to the chat once set.
  const settings: Record<string, unknown> = { model_id: model.id, updated_at: new Date().toISOString() };
  // Review round 5 (problem 4): an Orbit study mode is used now but saved only once the answer is reserved (below), so a
  // refused turn leaves the chat's saved mode as it was, the one the screen still shows. The four chats save it here.
  let orbitModeToSave: string | null = null;
  if (typeof body.mode === "string" && (STUDY_MODES as string[]).includes(body.mode)) {
    if (orbit) { orbitModeToSave = body.mode; conversation = { ...conversation, mode: body.mode }; }
    else settings.mode = conversation.mode = body.mode;
  }
  if (typeof body.courseOnly === "boolean") settings.course_only = conversation.course_only = body.courseOnly;
  await supabase.from("conversations").update(settings).eq("id", conversation.id);

  // ---- attachments: only the student's own, not-yet-used uploads; they now belong to this chat
  let linked: string[] = [];
  // #146 PR 8b fix round 4 (and round 6): files from Add from apps aren't left in the chat by a turn refused before its
  // question (which saves their app marker) is saved, so a later turn can't read them as a plain chat's files. Only the
  // files this request linked are unlinked; if that fails, the refusal is still returned.
  let justLinked: string[] = [];
  const unlinkAppFiles = async () => {
    if (!orbit?.appFiles || !justLinked.length) return;
    try { await supabase.from("files").update({ conversation_id: null }).in("id", justLinked).eq("conversation_id", conversation.id).eq("user_id", user.id); }
    catch { /* the refusal below is returned either way */ }
  };
  if (attachmentIds.length && !retry && !run) {
    const { data } = await supabase.from("files").select("id").in("id", attachmentIds).is("project_id", null).is("conversation_id", null);
    linked = (data ?? []).map((f) => f.id as string);
    if (linked.length) await supabase.from("files").update({ conversation_id: conversation.id }).in("id", linked);
    justLinked = linked;
    if (orbit) {
      // #146 PR 7a: Orbit never drops a file silently. app/api/orbit/route.ts already refused anything that isn't the
      // student's own unused (or this chat's) upload, before any write; this catches a file used elsewhere since then.
      const mine = await supabase.from("files").select("id").in("id", attachmentIds).eq("conversation_id", conversation.id).eq("user_id", user.id);
      if (mine.error) { await unlinkAppFiles(); return dbError(mine.error, "load_failed"); }
      if ((mine.data ?? []).length !== new Set(attachmentIds).size) {
        await unlinkAppFiles();
        return json({ error: "attachment_unavailable", conversationId: conversation.id }, 404);
      }
      linked = [...new Set(attachmentIds)];
    }
  }

  // ---- the student's message (or, on retry, reuse the last question; the failed reply is dropped only after the
  // answer is reserved, so a refused retry or edit keeps it)
  let userMessageId: string;
  let retryAfterSeq: number | null = null; // retry: replies after this question are replaced
  let editQuestionId: string | null = null; // edit: this question's text is rewritten once the answer is reserved
  let toolContextWasCompacted = false;
  let priorText = ""; // reply text from earlier rounds of a tool run
  if (run) {
    // Review round 5 (problem 3): Orbit reads the newest rows, bounded and owner-filtered like its history read below, so
    // a chat longer than the database's 1,000-row reply still finds its waiting reply; a failed read is refused, never
    // taken as an empty chat. The four chats read just the newest row and the newest question, owner-filtered, so a chat
    // past 1,000 rows finds them too; a failed read is refused the same way.
    const runQuery = supabase.from("messages").select("id, role, seq, content, model_id").eq("conversation_id", conversation.id).eq("user_id", user.id);
    let reply: { id: string; role: string; content: string | null; model_id: string | null } | undefined;
    let lastUser: { id: string } | undefined;
    if (orbit) {
      const { data: msgs, error: msgsError } = await runQuery.order("seq", { ascending: false }).limit(ORBIT_TOOLS.historyRows);
      if (msgsError) return json({ error: "history_unavailable", conversationId: conversation.id }, 503);
      const list = [...(msgs ?? [])].reverse();
      reply = list.at(-1);
      lastUser = [...list].reverse().find((m) => m.role === "user");
    } else {
      const newest = (q: typeof runQuery) => q.order("seq", { ascending: false }).limit(1);
      const [tail, asked] = await Promise.all([newest(runQuery), newest(supabase.from("messages").select("id, role, seq, content, model_id").eq("conversation_id", conversation.id).eq("user_id", user.id).eq("role", "user"))]);
      if (tail.error || asked.error) return json({ error: "history_unavailable", conversationId: conversation.id }, 503);
      reply = tail.data?.[0];
      lastUser = asked.data?.[0];
    }
    // Only the newest reply can be continued.
    if (!reply || reply.id !== run.replyId || reply.role !== "assistant" || !lastUser || (reply.model_id && reply.model_id!==model.id)) return json({ error: "bad_request" }, 400);
    userMessageId = lastUser.id;
    priorText = reply.content ?? "";
    // Optional activity storage (migration 0004): its absence must not break a valid continuation.
    const { data: previousActivity } = await supabase.from("messages").select("tool_log").eq("id", reply.id).maybeSingle();
    toolContextWasCompacted = Array.isArray(previousActivity?.tool_log) && previousActivity.tool_log.some((entry: { contextLimited?: boolean } | null) => entry?.contextLimited === true);
  } else if (retry && orbit) {
    // #146 PR 8c: Orbit's checked target (newest question and the replies after it); refused without one.
    const target = input.orbitRetry;
    if (!target) return json({ error: "bad_request", conversationId: conversation.id }, 400);
    retryAfterSeq = target.questionSeq;
    if (edit) editQuestionId = target.questionId;
    userMessageId = target.questionId;
  } else if (retry) {
    // The newest question only (owner-filtered), so a chat past 1,000 rows retries its newest question, not row 1,000.
    const { data: msgs, error: msgsError } = await supabase.from("messages").select("id, role, seq").eq("conversation_id", conversation.id).eq("user_id", user.id)
      .eq("kind", "text").eq("role", "user").order("seq", { ascending: false }).limit(1);
    if (msgsError) return json({ error: "history_unavailable", conversationId: conversation.id }, 503);
    const lastUser = msgs?.[0];
    if (!lastUser) return json({ error: "nothing_to_retry" }, 400);
    retryAfterSeq = lastUser.seq;
    if (edit && content) editQuestionId = lastUser.id;
    userMessageId = lastUser.id;
  } else {
    const { data, error } = await supabase
      .from("messages")
      // #146 PR 8b fix round 4: a question with files from Add from apps carries the app marker itself, saved with the
      // question and before any refusal point, so the chat counts as an app chat even if no reply row is ever saved.
      .insert({ conversation_id: conversation.id, user_id: user.id, role: "user", content, attachment_ids: linked, ...(orbit?.appFiles ? { orbit_details: APP_FILES_MARKER } : {}) })
      .select("id")
      .single();
    if (error || !data) { await unlinkAppFiles(); return dbError(error, "save_failed"); }
    userMessageId = data.id;
    await trackEvent(user.id,"message_sent",{modelId:model.id,provider,mode:conversation.mode,live:liveFor(provider)},conversation.id,`message:${data.id}`);
  }
  // The reply's ID exists before the first paid call, so every reservation in this turn names it (parentRequestId).
  // The reply row itself is still inserted only after the answer is reserved, so a refused turn leaves no empty reply.
  const replyId = run ? run.replyId : randomUUID();
  const turnSpend = (): Promise<TurnSpend> => readTurnSpend(user.id, conversation.id, replyId);

  // Profile + memories load in parallel with the rest (they don't depend on it).
  const personalP = loadPersonal(supabase);
  const voice = body.voice === true; // voice conversation: quick, short, no tools

  // ---- history
  // #146 PR 8c: Orbit reads its newest rows (then puts them in order), so a chat longer than the database's 1,000-row
  // reply still sends its newest question and replies. The four chats read every saved row, page by page
  // (lib/chat/history-pages.ts), so the summary and retrieval still see every older row, as they did under 1,000 rows.
  const historyColumns = "id, seq, role, content, status, kind, attachment_ids, model_id";
  // Review round 2 (suggestion 2): Orbit's read also names the owner, on top of RLS ("own messages": user_id = auth.uid()).
  const { data: historyRows, error: historyError } = orbit
    ? await supabase.from("messages").select(historyColumns).eq("conversation_id", conversation.id).eq("user_id", user.id).order("seq", { ascending: false }).limit(ORBIT_TOOLS.historyRows)
    // The conversation is owner-checked above and RLS keeps rows to the student's own. No user_id query filter, as
    // this read was before paging (test fixtures from main seed rows without user_id); instead a row saved under
    // another student's id is dropped here (tester round 1, bug 3). In production user_id is NOT NULL and equals the
    // owner, so nothing changes there.
    : await readAllMessages<Row & { user_id?: string | null }>(supabase, conversation.id, null, `${historyColumns}, user_id`).then((r) =>
      r.error ? r : { data: r.data.filter((m) => m.user_id == null || m.user_id === user.id), error: null });
  // Review round 3 (suggestion 2): a turn whose history can't be read is refused, never sent with no or partial history.
  // This is before any reservation or provider call; nothing is deleted (a retry keeps its old reply), and
  // runChatTurn gives the lease back.
  if (historyError) return json({ error: "history_unavailable", conversationId: conversation.id }, 503);
  const rawRows = orbit ? [...(historyRows ?? [])].reverse() : historyRows;
  // #146 PR 8c (review round 1, problem 1): when that read is cut short (the row cap, or the database's own reply cap),
  // rows older than it may never have been summarized. If any saved row sits between the summary's checkpoint and the
  // oldest row read, the summary is not moved past them (it would claim to cover rows it never read) and the turn says
  // older messages may be missing. One bounded read; a read that fails counts as a gap. Like the plain path's
  // canSummarize (app/api/orbit/route.ts).
  // Review round 2 (suggestion 3): no read is needed when the summary already reaches the row just before the oldest row
  // read: seq is a whole number, so no row can sit between them. A read shorter than ORBIT_TOOLS.historyRows is NOT taken
  // as the whole chat: the database's own reply cap can be lower than historyRows, and then a short read still leaves
  // older rows unread.
  let orbitHistoryGap = false;
  if (orbit && rawRows?.length && !(conversation.summary_upto != null && conversation.summary_upto >= rawRows[0].seq - 1)) {
    let unread = supabase.from("messages").select("id").eq("conversation_id", conversation.id).eq("user_id", user.id).lt("seq", rawRows[0].seq);
    if (conversation.summary_upto != null) unread = unread.gt("seq", conversation.summary_upto);
    const { data: older, error: olderError } = await unread.limit(1);
    orbitHistoryGap = Boolean(olderError) || Boolean(older?.length);
  }
  // Saved replies keep their hidden "Related" line (lib/chat/related.ts); it never goes back to a model, a summary or
  // retrieval, all of which read these rows.
  // #146 PR 9a: in Orbit, a created image stays in the history as a neutral marker (lib/orbit/image-marker.ts), never
  // as its prompt and never silently dropped. The four chats (orbit null) keep text rows only, as before.
  const rows = ((rawRows ?? []) as Row[]).map((m) => (orbit && isImageReply(m) ? { ...withImageMarker(m), kind: "text", model_id: null } : m)).map(withoutRelated).filter(
    (m) => m.kind === "text" && m.status !== "error" && m.id !== run?.replyId && (m.content || m.attachment_ids?.length) &&
      !(retryAfterSeq !== null && m.role === "assistant" && m.seq > retryAfterSeq), // the reply this retry replaces
  ).map((m) => (m.id === editQuestionId ? { ...m, content } : m));
  const history: ChatTurn[] = rows.map((m) => ({ role: m.role, content: m.content }));
  const previousModel = [...rows].reverse().find(m=>m.role==='assistant')?.model_id;
  if (!retry && !run && previousModel && previousModel!==model.id) await trackEvent(user.id,"model_switched",{modelId:model.id,provider},conversation.id,`switch:${userMessageId}`);
  const question = [...rows].reverse().find((m) => m.role === "user")?.content ?? content;

  // ---- course + material from files
  let parentSyllabusId: string | null = null;
  let project: { name: string; instructions: string; parent_course_id?: string | null; course_data?: unknown; syllabus_id?: string | null } | null = null;
  if (contextProjectId) {
    const { data } = await supabase.from("projects").select("name, instructions, parent_course_id, course_data, syllabus_id").eq("id", contextProjectId).eq("user_id", user.id).maybeSingle();
    project = data;
    if (project?.parent_course_id) {
      const parent = await supabase.from("projects").select("syllabus_id").eq("id", project.parent_course_id).eq("user_id", user.id).maybeSingle();
      if (parent.error || !parent.data) throw new Error("course_unavailable");
      parentSyllabusId = parent.data.syllabus_id;
    } else if (project?.course_data) {
      parentSyllabusId = project.syllabus_id ?? null;
    }
    if(project){const context=await courseContext(supabase,user.id,contextProjectId!,content,false);project.instructions += "\n"+context.block;}
  }
  // The files an Orbit turn reads as if just attached (#146 PR 7a, PR 8c): the newest question's with files, no newer
  // than the retried question on a retry or edit.
  const orbitLatestFiles = [...rows].reverse().find((r) => r.role === "user" && r.attachment_ids?.length && (retryAfterSeq === null || r.seq <= retryAfterSeq))?.attachment_ids ?? [];
  const attachmentImageCandidates = [...new Set(rows.flatMap(r => r.attachment_ids ?? []))];
  const { data: imageFiles } = attachmentImageCandidates.length
    ? await supabase.from("files").select("id").in("id", attachmentImageCandidates).eq("kind", "image")
    : { data: [] };
  const imageCount = Math.min(MAX_IMAGES, imageFiles?.length ?? 0);
  const largeMaterialTask = /\b(summari[sz]e|review|compare|entire|whole)\b/i.test(question);
  // Scope rules here (and in gatherMaterial) are restated by courseFiles in app/api/orbit/route.ts, which chooses a
  // course-only turn's AI from them (#146 PR 7b): change both together.
  const materialFor = (maxVisualPages?: number) => gatherMaterial(supabase, {
    conversationId: conversation.id, projectId: project?.course_data ? null : contextProjectId, parentFileId: parentSyllabusId, parentProjectId: project?.parent_course_id ?? (project?.course_data ? contextProjectId : null), question,
    // #146 PR 7a: an Orbit follow-up (or Continue) with no new file reads the chat's latest files as if just attached
    // (whole small files, scanned pages), so the one AI still sees them (plan section 10). The four chats are unchanged.
    // #146 PR 8c (review round 6): an Orbit Try again, Regenerate or Edit picks files exactly as the original send did:
    // the latest files as of the retried question (its own, else the newest earlier question's), never a file attached
    // after it. Without this a follow-up's retry read no file and lost the grounded reply it replaced.
    newAttachmentIds: orbit
      ? (retry || !linked.length ? orbitLatestFiles : linked)
      : retry ? rows.at(-1)?.attachment_ids ?? [] : linked,
    pdfInput: PDF_INPUT[provider], imageSlots: Math.max(0, MAX_IMAGES - imageCount),
    tokenBudget: largeMaterialTask ? CONTEXT.largeTaskMaterialTokens : CONTEXT.materialTokens,
    referencedAttachmentIds: [...rows].reverse().find(r => r.role === "user" && r.attachment_ids?.length)?.attachment_ids ?? [],
    // The student's earlier questions, newest first, for a chain of follow-ups (followUpReference; #146 PR 7b). Orbit's
    // course-only route reads the same rows (earlierQuestions in app/api/orbit/route.ts) to choose its AI.
    earlierQuestions: rows.filter((m) => m.role === "user").slice(0, -1).reverse().slice(0, FOLLOW_UP_LOOKBACK).map((m) => m.content),
    ...(maxVisualPages !== undefined ? { maxVisualPages } : {}),
  });
  let material = await materialFor();

  const live = liveFor(provider);
  let requestId: string = randomUUID(); // Orbit: replaced by the round's ledger ID just before the answer is reserved
  let apiKey: string | null = null;
  if (live) {
    apiKey = apiKeyFor(provider);
    if (!apiKey) return json({ error: "not_configured", conversationId: conversation.id }, 503);
    if (await isProviderDisabled(provider)) return json({ error: "provider_disabled", conversationId: conversation.id }, 503);
    if (await overRateLimit(user.id)) return json({ error: "rate_limited", conversationId: conversation.id }, 429);
  }

  // ---- web search ("Search the web" on, not with "only my course material"). One search per question, charged like
  // any call, saved on the question so later turns and other models use the same results. web_results: migration 0007.
  type SavedSearch = { query: string; results: WebResult[]; at: string; failed?: boolean; earlier?: {count:number;at:string} };
  let web: SavedSearch | null = null;
  const webNotes: string[] = [];
  let webSkipped = false; // asked to search, but search isn't available here: the student is told too (meta.webSkipped)
  let searchCall: ReturnType<typeof requestedSearch> = null;
  try { searchCall = run ? requestedSearch(run.steps) : null; }
  catch { return json({error:"bad_request",conversationId:conversation.id},400); }
  if (searchCall && (conversation.course_only || voice)) return json({error:"bad_request",conversationId:conversation.id},400);
  // #146 PR 8a: Orbit never offers the AI a search tool, so a run never carries one (the route refuses it first).
  if (orbit && searchCall) return json({error:"bad_request",conversationId:conversation.id},400);
  let wantsWeb = (body.web === true || Boolean(searchCall)) && !conversation.course_only;
  let currentSearch = false;
  let previousWeb: SavedSearch | null = null;
  const orbitEdit = Boolean(orbit && editQuestionId); // #146 PR 8c
  let editSearch: SavedSearch | null | undefined; // an Orbit edit's new search, saved with the new words once the answer is reserved
  {
    // #146 PR 8c: Orbit reads only the newest questions (it uses the last three), newest first and bounded. The four chats
    // do the same, owner-filtered, so a chat past 1,000 rows still finds its newest saved search.
    const savedQuery = supabase.from("messages").select("id, seq, role, web_results").eq("conversation_id", conversation.id);
    const { data: saved, error: savedErr } = await (orbit ? savedQuery : savedQuery.eq("user_id", user.id))
      .eq("role", "user").order("seq", { ascending: false }).limit(3).then((r) => ({ ...r, data: r.data ? [...r.data].reverse() : r.data }));
    if (!savedErr) {
      // #146 PR 8c (item 61): an edited question's old search was for its old words, so it is never reused as its own.
      const asked = (saved ?? []).filter((m) => m.role === "user").map((m) => (orbitEdit && m.id === userMessageId ? { ...m, web_results: null } : m));
      const mine = asked.find((m) => m.id === userMessageId);
      // This question's search (a retry or a tool round), else the latest from the last two questions (a follow-up).
      const recent = asked.slice(-3).reverse().find((m) => m.web_results);
      currentSearch = Boolean(mine?.web_results);
      // Reuse only the latest search-sized set. Its numbering stays stable if this turn then asks for a fresh search.
      const previous = recent?.web_results as SavedSearch | undefined;
      previousWeb = previous ? {...previous,results:previous.results.slice(previous.earlier?.count ?? 0).slice(-WEB_SEARCH.maxResults),earlier:undefined} : null;
      web = ((mine?.web_results ?? (!wantsWeb ? previousWeb : null)) as SavedSearch | null) ?? null;
    }
  }
  // #146 PR 9b: an Orbit voice turn answers in at most VOICE_MAX_OUTPUT tokens, as in the four chats. This one cap sizes
  // the reservation, the search-fit and summary-fit checks and the adapter's maxOutput.
  const orbitMaxOutput = orbit ? Math.min(model.maxOutputTokens, orbit.maxOutputTokens, voice ? VOICE_MAX_OUTPUT : orbit.maxOutputTokens) : 0;
  if (orbit && wantsWeb && !web && live && searchKey()) {
    // The search, and a final answer at least as large as the question plus every result, must fit in $0.15.
    try {
      checkCall(await turnSpend(), SEARCH_MICROS, reservationMicros(model, estimateTokens(question) + SEARCH_RESULT_TOKENS + 2_000, orbitMaxOutput));
    } catch (error) {
      if (!(error instanceof ToolBudgetError) || error.code === "orbit_budget_unreadable") return json({ error: "reserve_failed", conversationId: conversation.id }, 503);
      wantsWeb = false; searchState = "skipped"; orbitNotices.push("tools_withheld");
      webNotes.push("The student asked to search the web, but there wasn't room for a search within this question's limit, so none ran. Say so in one sentence and answer from what you know, clearly marked as not from a search.");
    }
  }
  if (wantsWeb && !web) {
    const key = searchKey();
    if (!live || !key) webSkipped = true;
    if (!live) webNotes.push("The student asked to search the web, but Orbit AI is in demo mode, so no search ran. Say so in one sentence.");
    else if (!key) webNotes.push("The student asked to search the web, but web search isn't set up yet (no search key). Say so in one sentence and answer from what you know, clearly marked as not from a search.");
    else {
      const previousQ = rows.filter((m) => m.role === "user").at(-2)?.content;
      const query = searchCall?.query ?? searchQuery(question, previousQ);
      if (request.signal.aborted) return json({error:"cancelled",conversationId:conversation.id},499);
      // One ledger claim per question, even when two continuation requests race or saving results fails.
      // #146 PR 8c: an Orbit edit's search is a new one for its new words, inside the new reply's $0.15.
      const searchHex = createHash("sha256").update(`web-search:${user.id}:${userMessageId}${orbitEdit ? `:edit:${replyId}` : ""}`).digest("hex").slice(0,32);
      const searchId = `${searchHex.slice(0,8)}-${searchHex.slice(8,12)}-${searchHex.slice(12,16)}-${searchHex.slice(16,20)}-${searchHex.slice(20)}`;
      const cost = Math.ceil(WEB_SEARCH.pricePerSearch * 1_000_000);
      if (deadline?.aborted) return json({error:"orbit_turn_timeout",conversationId:conversation.id},504);
      const r = await reserve(user.id, searchId, "web-search", "text", cost, {conversationId:conversation.id,userMessageId,parentRequestId:replyId,provider:"tavily",operation:"search",unitCostUsdMicros:cost,apiModel:"basic",unitType:"request",units:1,costBasis:"estimated"});
      if (!r.ok) return json({ error: r.reason === "budget" ? "budget" : r.reason === "global_stop" ? "paused" : r.reason === "duplicate" ? "search_in_progress" : "reserve_failed", conversationId: conversation.id }, r.reason === "budget" ? 402 : r.reason === "duplicate" ? 409 : 503);
      try {
        const results = await webSearch(query, key, AbortSignal.any([request.signal,AbortSignal.timeout(20_000),...(deadline ? [deadline] : [])]));
        await settle(searchId, "settled", cost);
        const earlier = searchCall && previousWeb && !previousWeb.failed ? previousWeb : null;
        web = { query, results:[...(earlier?.results ?? []),...results], at: new Date().toISOString(),
          ...(earlier?.results.length ? {earlier:{count:earlier.results.length,at:earlier.at}} : {}) };
        currentSearch = true;
        if (orbitEdit) editSearch = web; // saved with the new words once the answer is reserved (item 61)
        else {
        const savedSearch = await supabase.from("messages").update({ web_results: web }).eq("id", userMessageId).select("id").maybeSingle();
        if (savedSearch.error || !savedSearch.data) return json({error:"search_save_failed",conversationId:conversation.id},503);
        }
        if (!results.length) webNotes.push(`A web search for "${query}" found nothing. Say so, and answer from what you know, clearly marked as not from a search.`);
      } catch {
        await settle(searchId, "uncertain", 0, undefined, "search_failed");
        // Remember the failed attempt too: later Python/tool rounds must not silently buy another search.
        web = {query,results:[],at:new Date().toISOString(),failed:true};
        currentSearch = true;
        if (orbitEdit) editSearch = web;
        else {
        const savedFailure = await supabase.from("messages").update({web_results:web}).eq("id",userMessageId).select("id").maybeSingle();
        if (savedFailure.error || !savedFailure.data) return json({error:"search_save_failed",conversationId:conversation.id},503);
        }
      }
    }
  }
  if (request.signal.aborted) return json({error:"cancelled",conversationId:conversation.id},499);
  if (web?.failed) webNotes.push("The web search failed this time. Say so in one sentence, and answer from what you know, clearly marked as not from a search.");
  if (orbit && (wantsWeb || web) && !searchState) searchState = web?.failed ? "failed" : web ? (web.results.length ? "ok" : "empty") : "unavailable";
  const webSources: Source[] = (web?.results ?? []).map((w, i) => ({
    n: i + 1, kind: "web", url: w.url, fileId: "", fileName: domainOf(w.url), page: null,
    label: `${domainOf(w.url)} — ${w.title}`, excerpt: w.content.slice(0, 600),
  }));
  const webBlock = web && webSources.length
    ? `Web search results for "${web.query}" (searched ${web.at.slice(0, 10)}):\n` + (web.results.map((w, i) => `[W${i + 1}]${web.earlier && i<web.earlier.count ? ` (earlier search: ${web.earlier.at.slice(0,10)})` : ""} ${w.title} — ${w.url}${w.published ? ` (published ${w.published.slice(0, 10)})` : ""}\n${w.content}`).join("\n\n"))
    : "";
  // Search evidence is generated here, never accepted from a browser continuation.
  if (run && searchCall) {
    const output = webBlock || webNotes.join("\n") || "Web search returned no results. Do not invent sources.";
    const result = run.steps[searchCall.index].results[searchCall.resultIndex];
    result.output = output;
    result.status = currentSearch && !web?.failed ? "ok" : "error";
  }
  let allSources = [...material.sources, ...webSources];

  // ---- quiz progress (this chat + earlier quizzes in the course). quiz_state comes with migration 0006.
  let quizState: QuizState | null = null;
  let quizText = "";
  if (conversation.mode === "quiz") {
    const { data: q } = await supabase.from("conversations").select("quiz_state").eq("id", conversation.id).maybeSingle();
    quizState = (q?.quiz_state as QuizState | null) ?? null;
    let course: QuizState | null = null;
    if (conversation.project_id) {
      const { data: others } = await supabase.from("conversations").select("id, quiz_state").eq("project_id", conversation.project_id);
      course = mergeQuiz((others ?? []).filter((c) => c.id !== conversation.id).map((c) => c.quiz_state as QuizState | null));
    }
    quizText = quizContext(quizState, course);
  }

  // ---- the student's profile and saved memories (Settings; migration 0008)
  const personal = await personalP;
  const selectedMemories = relevantMemories(personal.memories, question);
  const promptBase = {
    modelLabel: model.label, personal: personalPrompt(personal.profile, selectedMemories), projectName: project?.name, projectInstructions: project?.instructions,
    mode: conversation.mode as StudyMode, quiz: quizText, quizFormat: activeStudyInstructions?.format, material: material.block, courseOnly: conversation.course_only,
    hasFiles: material.hasFiles, unreadable: material.unreadable, notes: [...material.notes, ...webNotes], web: webBlock, voice,
  };
  const stepsUsed = run?.steps.length ?? 0;
  const codeOn = body.code === true;
  // Installed + connected plugins (Plugins page) and installed skills; the browser runs plugin tools with the student's sign-in.
  const pluginIds = FOLDER_ACCESS[provider] && Array.isArray(body.plugins) ? [...new Set(body.plugins.filter(isPluginId))] : [];
  const skillText = skillsPrompt(body.skills);
  const automaticSearch = live && Boolean(searchKey()) && !conversation.course_only && !voice && !currentSearch && !searchCall && !orbit; // Orbit: the server searches before the answer, only for "Search the web" (fix round 6)
  // #146 PR 8a: what the student chose in Orbit: Run Python and/or their folder. Never a search tool (the server searches
  // once, before round 1). A voice turn offers no tools (the route refuses voice with these).
  // #146 PR 8b: and the plugins the student chose (the route checked them; never tool definitions from the browser).
  const orbitChosen = orbit && !voice ? [...(codeOn ? CODE_TOOLS : []), ...(folderName ? FOLDER_TOOLS : []), ...pluginTools(pluginIds)] : [];
  // The tool results already in this request; the rest of CONTEXT.toolInputTokens is the room a final answer must keep.
  // Second-model review, finding 3: measured as sent, after results are shortened to fit CONTEXT.toolInputTokens (below),
  // so one large result doesn't take tools away from a request that would fit.
  const priorRunTokens = run ? fitToolContext(run.steps, CONTEXT.toolInputTokens)?.tokens ?? estimateTokens(JSON.stringify(run.steps)) : 0;
  const toolHeadroom = Math.max(0, CONTEXT.toolInputTokens - priorRunTokens);
  let orbitInputCap = Infinity, plainCap = Infinity, toolsWithheld = false;
  if (orbit && live) {
    // $0.15: the answer must fit what the turn has left (the search, if any, already counts). The request itself is
    // capped, so older messages are left out before it is refused.
    let spend: TurnSpend;
    try { spend = await turnSpend(); }
    catch { return json({ error: "reserve_failed", conversationId: conversation.id }, 503); }
    // #146 PR 8a: the ninth call of a turn (a later tool round) says so, rather than "no room".
    if (spend.calls >= TOOL_TURN_MAX_CALLS) return json({ error: "orbit_call_limit", conversationId: conversation.id }, 402);
    const ceiling = Math.min(model.contextTokens - model.maxOutputTokens, CONTEXT.maximumInputTokens);
    orbitInputCap = plainCap = largestInput(spend, model, orbitMaxOutput, ceiling);
    if (orbitInputCap <= 0) return json({ error: "orbit_turn_budget", conversationId: conversation.id }, 402);
    // #146 PR 8a (item 5): tools are offered only if this request AND a final answer after it fit. The request is
    // capped to that (older messages go first); if nothing fits, no tools are offered (tools_withheld, below).
    if (orbitChosen.length && stepsUsed < MAX_TOOL_STEPS) {
      const toolCap = largestInput(spend, model, orbitMaxOutput, ceiling, toolHeadroom);
      if (toolCap > 0) orbitInputCap = toolCap; else toolsWithheld = true;
    }
  }
  const offered = orbit ? (toolsWithheld ? [] : orbitChosen) : [...(automaticSearch ? SEARCH_TOOLS : []), ...(codeOn ? CODE_TOOLS : []), ...(folderName ? FOLDER_TOOLS : []), ...pluginTools(pluginIds)];
  let tools = offered.length && stepsUsed < MAX_TOOL_STEPS && !voice ? offered : undefined;
  const toolAllowance = () => (tools ? estimateTokens(JSON.stringify(tools)) + 400 : 0);
  // Second-model review, finding 2: a later Orbit round whose tools are withheld still has tool calls and results in its
  // history, which the providers refuse without the tool definitions (and dropping them changes the cached prefix). The
  // same definitions go with the request, with tool choice "none", and count as input like offered ones. Orbit only.
  const heldTools = () => (orbit && !tools && orbitChosen.length && stepsUsed > 0 ? orbitChosen : undefined);
  // With the same 400-token safety allowance as offered tools (second-model suggestion), so the reservation covers them.
  // Fix round 5: the usage record lists that 400 under toolSafetyAllowanceTokens, as it does for offered tools.
  const heldToolSafetyTokens = () => (heldTools() ? 400 : 0);
  const heldToolTokens = () => { const held = heldTools(); return held ? estimateTokens(JSON.stringify(held)) + heldToolSafetyTokens() : 0; };
  let offeredToolSchemaTokens = tools ? estimateTokens(JSON.stringify(tools)) : 0;
  let toolSafetyAllowanceTokens = tools ? 400 : 0;
  let offeredToolAllowanceTokens = offeredToolSchemaTokens + toolSafetyAllowanceTokens;
  // The four chats (orbit null) keep exactly the same text. In Orbit the folder prompt goes only with the folder tools.
  const folderTextFor = () => [
    (automaticSearch && tools) || searchCall ? SEARCH_PROMPT + (searchCall ? " The search for this question has already been attempted. Do not request another search; use its results or disclose its failure." : "") : "",
    codeOn && tools ? codePrompt(material.dataFiles) : "",
    folderName && !voice && (!orbit || tools) ? folderPrompt(folderName, MAX_TOOL_STEPS - stepsUsed) : "",
    pluginIds.length && tools ? pluginPrompt(pluginIds, Array.isArray(body.mentions) ? body.mentions.filter((m): m is PluginId => isPluginId(m) && pluginIds.includes(m)) : []) : "",
    skillText,
  ].filter(Boolean).join("\n\n");
  let folderText = folderTextFor();
  // Orbit only. #146 PR 8b: it names what the student turned on, plugins included.
  const WITHHELD_NOTE = orbitWithheldNote({ python: codeOn, folder: Boolean(folderName), plugins: pluginIds });
  const withholdTools = () => {
    tools = undefined; toolsWithheld = true; orbitInputCap = plainCap; folderText = folderTextFor();
    offeredToolSchemaTokens = 0; toolSafetyAllowanceTokens = 0; offeredToolAllowanceTokens = toolAllowance();
  };
  const inputCeiling = Math.min(model.contextTokens - model.maxOutputTokens, CONTEXT.maximumInputTokens);
  const fixedFor = () => estimateTokens([systemPrompt(promptBase), activeStudyInstructions?.prompt, folderText, orbit?.systemNote].filter(Boolean).join("\n\n")) + imageCount * IMAGE_TOKENS + material.visualTokens + offeredToolAllowanceTokens + heldToolTokens();
  let fixedTokens = fixedFor();
  // #146 PR 8a (item 5, step 3): if even the question, instructions and tool results so far don't fit with room for a
  // final answer, no tools are offered (before any scanned pages are left out for room).
  if (orbit && live && tools && fixedTokens + estimateTokens(question) + priorRunTokens > orbitInputCap) { withholdTools(); fixedTokens = fixedFor(); }
  if (orbit && toolsWithheld && orbitChosen.length) { orbitNotices.push("tools_withheld"); promptBase.notes.push(WITHHELD_NOTE); fixedTokens = fixedFor(); }
  if (orbit && live && fixedTokens + estimateTokens(question) > orbitInputCap) {
    // #146 PR 7a (Noah's December 20 answer 2): too big for the question's $0.15 or the AI's context. Read fewer
    // scanned or picture pages, from the end, until the question and the pages fit; say which were read. Text passages
    // are never dropped here. Nothing is reserved yet; if even no pages fit, the answer check below refuses (402).
    const sent = material.visualPages.reduce((n, v) => n + v.pages.length, 0);
    if (sent) {
      const keep = Math.max(0, sent - Math.ceil((fixedTokens + estimateTokens(question) - orbitInputCap) / PAGE_TOKENS));
      // A scanned file with none of its pages left has nothing to read: refuse before any charge rather than answer blind.
      if (keep === 0 && !material.sources.some((src) => src.excerpt !== "(page read as an image)")) return json({ error: "orbit_turn_budget", conversationId: conversation.id }, 402);
      material = await materialFor(keep);
      allSources = [...material.sources, ...webSources];
      Object.assign(promptBase, { material: material.block, hasFiles: material.hasFiles, unreadable: material.unreadable, notes: [...material.notes, ...webNotes] });
      for (const v of material.visualPages.filter((x) => x.skipped.length)) {
        promptBase.notes.push(`To stay within this question's limit, Orbit read ${v.pages.length ? `pages ${v.pages.join(", ")}` : "none of the pages"} of ${v.fileName} as images, not pages ${v.skipped.join(", ")}. Say which pages you read, and that the student can ask about the others in another message.`);
      }
      fixedTokens = fixedFor();
    }
  }
  // #146 PR 7b (review round 1, problem 1): a scanned course file whose pages weren't sent (the question didn't name it,
  // or they didn't fit) wasn't read. The AI is told, and so is the student (notice below). Orbit only.
  const unreadScans = (orbit?.courseScans ?? []).filter(f => !material.visualPages.some(v => v.fileId === f.id && v.pages.length));
  if (unreadScans.length) {
    promptBase.notes.push(`${unreadScans.map(f => f.name).join(", ")} ${unreadScans.length === 1 ? "is a scanned file" : "are scanned files"} with no searchable text and ${unreadScans.length === 1 ? "wasn't" : "weren't"} read for this question. If the answer may be in ${unreadScans.length === 1 ? "it" : "them"}, say so, and suggest asking about ${unreadScans.length === 1 ? "it" : "one"} by name (and page).`);
    orbitNotices.push("course_scan_unread");
    fixedTokens = fixedFor();
  }
  // Tool evidence shares the same allowance as the question, instructions, summary and history.
  // Always protect the newest question; large tool results are excerpted automatically before history selection.
  const toolBudget = Math.max(0, Math.min(CONTEXT.toolInputTokens, inputCeiling - fixedTokens - estimateTokens(question) - SUMMARY_TOKENS - CONTEXT.retrievalTokens - CONTEXT.toolSafetyTokens));
  const toolContext = fitToolContext(run?.steps ?? [], toolBudget);
  if (!toolContext) return json({ error: "context_too_large", conversationId: conversation.id }, 413);
  const toolContextCompacted = toolContextWasCompacted || toolContext.compacted;
  const runTurns = toolContext.turns;
  const runTokens = toolContext.tokens;
  const baseTokens = fixedTokens + runTokens;
  const economicTarget = economicInputBudget(history, baseTokens + SUMMARY_TOKENS + CONTEXT.retrievalTokens,
    model.contextTokens - model.maxOutputTokens, Boolean(tools || largeMaterialTask && material.hasFiles || material.visualTokens));
  const contextTarget = Math.min(economicTarget, orbitInputCap);
  const ctx = buildEconomicContext(history, Math.max(0, contextTarget - baseTokens - SUMMARY_TOKENS - CONTEXT.retrievalTokens));
  if (orbit && contextTarget < economicTarget && ctx.dropped && !buildEconomicContext(history, Math.max(0, economicTarget - baseTokens - SUMMARY_TOKENS - CONTEXT.retrievalTokens)).dropped) {
    orbitNotices.push("history_trimmed");
    promptBase.notes.push("Some older messages in this chat were left out of this request to stay within the question's limit. Don't claim to remember them.");
  }

  // ---- long chat: fold messages that no longer fit into a running summary (live only; charged like any call).
  // The summary is only sent when older messages are actually left out (a bigger model may see them all).
  let summary: string | null = null;
  if (orbitHistoryGap) {
    // The saved summary still covers what it covered; nothing newer is folded in past the unread rows.
    summary = conversation.summary;
    orbitNotices.push("summary_skipped");
    promptBase.notes.push("Older messages in this chat were left out of this request and the summary was not brought up to date, so it may not cover them. Don't claim to remember them.");
  } else if (ctx.dropped) {
    summary = conversation.summary;
    const droppedRows = rows.slice(0, rows.length - ctx.turns.length);
    let summaryFits = true;
    if (orbit && live && apiKey) {
      // A summary that is due is skipped if it and the answer can't both fit in $0.15. Both are told.
      // With tools offered (#146 PR 8a), the room for a final answer after them is kept too.
      try { checkCall(await turnSpend(), summaryBoundMicros(provider), reservationMicros(model, Math.min(contextTarget, orbitInputCap), orbitMaxOutput) + (tools ? reservationMicros(model, Math.min(contextTarget, orbitInputCap) + toolHeadroom, orbitMaxOutput) : 0)); }
      catch (error) {
        if (!(error instanceof ToolBudgetError) || error.code === "orbit_budget_unreadable") return json({ error: "reserve_failed", conversationId: conversation.id }, 503);
        summaryFits = false; orbitNotices.push("summary_skipped");
        promptBase.notes.push("Older messages in this chat were left out of this request and the summary was not brought up to date, so it may not cover them. Don't claim to remember them.");
      }
    }
    if (live && apiKey && summaryFits && !deadline?.aborted) {
      const ids = [...new Set(droppedRows.flatMap((r) => r.attachment_ids ?? []))];
      const names = new Map<string, string>();
      if (ids.length) {
        const { data: f } = await supabase.from("files").select("id, name").in("id", ids);
        for (const x of f ?? []) names.set(x.id as string, x.name as string);
      }
      summary = await updateSummary({
        supabase, userId: user.id, conversationId: conversation.id, userMessageId, parentRequestId: replyId, provider, apiKey,
        existing: conversation.summary, existingUpto: conversation.summary_upto,
        dropped: droppedRows.map((r) => ({ ...r, files: (r.attachment_ids ?? []).map((id) => names.get(id)).filter((n): n is string => Boolean(n)) })),
      });
    }
  }

  const keptIds = new Set(rows.slice(rows.length-ctx.turns.length).map(r=>r.id));
  // #146 PR 8c (item 28, D4): on an Orbit tool turn the older-message lookup runs in round 1 only, never in a folder chat,
  // and only if it, the answer and (with tools offered) a final answer after them fit the turn's $0.15 and 8 calls.
  // Otherwise it is skipped (the answer still runs and the AI isn't told of excerpts it wasn't given). Later rounds run
  // without it; no second lookup is bought. A ledger that can't be read refuses the turn, as every Orbit pre-check does.
  let orbitLookup = false;
  if (orbit && live && !run && !folderName && !orbit.folderChat && (ctx.dropped || personal.memories.length>12) && personal.profile?.memory_enabled && process.env.SMART_MEMORY_ENABLED === "on") {
    const lookupMicros = lookupBoundMicros();
    let spend: TurnSpend;
    try { spend = await turnSpend(); }
    catch { return json({ error: "reserve_failed", conversationId: conversation.id }, 503); }
    const answerAfter = reservationMicros(model, contextTarget + heldToolTokens(), orbitMaxOutput) + (tools ? reservationMicros(model, contextTarget + heldToolTokens() + toolHeadroom, orbitMaxOutput) : 0);
    try { if (spend.calls + 2 + (tools ? 1 : 0) > TOOL_TURN_MAX_CALLS) throw new ToolBudgetError("orbit_call_limit"); checkCall(spend, lookupMicros, answerAfter); orbitLookup = true; }
    catch (error) { if (!(error instanceof ToolBudgetError) || error.code === "orbit_budget_unreadable") return json({ error: "reserve_failed", conversationId: conversation.id }, 503); }
  }
  const retrieval = (!orbit || orbitLookup) && live && (ctx.dropped || personal.memories.length>12) ? await retrieveRelevant({supabase,userId:user.id,conversationId:conversation.id,userMessageId,parentRequestId:replyId,
    enabled:Boolean(personal.profile?.memory_enabled),query:question,excluded:new Set([...keptIds,...selectedMemories.map(m=>m.id)]),memories:personal.memories,
    sources:[...(summary ? [{id:conversation.id,kind:"summary" as const,content:summary}] : []),
      ...rows.filter(r=>!keptIds.has(r.id)).reverse().map(r=>({id:r.id,kind:"message" as const,content:r.content}))]}) : {block:"",count:0};
  if (retrieval.count) await trackEvent(user.id,"context_retrieved",{count:retrieval.count,live},conversation.id,`retrieved:${requestId}`);
  // Disclose incomplete summary coverage, including budget failures and gradual backlog processing.
  let summaryIncomplete = orbitHistoryGap;
  if (ctx.dropped && !orbitHistoryGap) {
    const {data: checkpoint} = await supabase.from("conversations").select("summary_upto").eq("id",conversation.id).maybeSingle();
    const lastDropped = rows[rows.length-ctx.turns.length-1]?.seq;
    summaryIncomplete = lastDropped!=null && (checkpoint?.summary_upto==null || checkpoint.summary_upto<lastDropped);
  }

  // ---- images on the kept turns go to the vision model
  const keptRows = rows.slice(rows.length - ctx.turns.length);
  const { images, leftOut: imagesLeftOut, sent: imagesSent } = await loadImages(supabase, keptRows.map((r, i) => ({ messageIndex: i, ids: r.attachment_ids ?? [] })).filter((m) => m.ids.length));
  // Images beyond the newest MAX_IMAGES (or not downloadable) aren't sent: the AI is told which, so it never claims to have seen them.
  if (imagesLeftOut.length) promptBase.notes.push(imagesLeftOutNote(imagesLeftOut, imagesSent));
  // PDF pages to read visually and matching course images go with the question (the newest student message).
  const questionAt = ctx.turns.map((t) => t.role).lastIndexOf("user");
  const turns: ChatTurn[] = [
    ...ctx.turns.map((t, i) => {
      const withImages = images.has(i) ? { ...t, images: images.get(i) } : t;
      if (i !== questionAt || (!material.documents.length && !material.images.length)) return withImages;
      return { ...withImages, documents: material.documents, images: [...(withImages.images ?? []), ...material.images] };
    }),
    ...runTurns,
  ];
  // Public YouTube links in the question: Gemini watches the video itself (lib/connectors/youtube.ts).
  const videos = provider === "google" && questionAt >= 0 ? youtubeLinks(turns[questionAt].content) : [];
  if (videos.length) turns[questionAt] = { ...turns[questionAt], videos };

  // #146 PR 7b (D5): with course-only on, images sent with this question are not "nothing matched" (all chats).
  const systemFor = () => [systemPrompt({ ...promptBase, summary, retrieved:retrieval.block, imagesShown: imagesSent > 0 || material.images.length > 0 }), activeStudyInstructions?.prompt, folderText, orbit?.systemNote].filter(Boolean).join("\n\n");
  let system = systemFor();
  // Tool definitions count as input too (~1.5k tokens for all of them).
  const inputFor = () => ctx.tokens + runTokens + offeredToolAllowanceTokens + heldToolTokens() + estimateTokens(system) + [...images.values()].flat().length * IMAGE_TOKENS + material.visualTokens;
  let inputTokens = inputFor();
  // #146 PR 8a (review round 1): the request as built (summary, history, tool results) must still leave room for a final
  // answer after a tools round. If it doesn't, no tools are offered, so this answer is the last and still finishes.
  if (orbit && live && tools) {
    let spend: TurnSpend;
    try { spend = await turnSpend(); }
    catch { return json({ error: "reserve_failed", conversationId: conversation.id }, 503); }
    if (!answerFits(spend, model, inputTokens, orbitMaxOutput, toolHeadroom)) {
      withholdTools();
      if (orbitChosen.length) { orbitNotices.push("tools_withheld"); if (!promptBase.notes.includes(WITHHELD_NOTE)) promptBase.notes.push(WITHHELD_NOTE); }
      system = systemFor(); inputTokens = inputFor();
    }
  }
  // Video duration cannot be inferred from a URL. Count the complete request before paid generation;
  // fail closed on unavailable/malformed counts rather than fall back to a fixed-duration estimate.
  // What the provider request carries: the offered tools, or (finding 2) the withheld ones with tool choice "none".
  const requestTools = (): Pick<StreamArgs, "tools" | "toolChoice"> => { const held = heldTools(); return held ? { tools: held, toolChoice: "none" } : { tools }; };
  if (videos.length && live && apiKey) {
    try {
      const count = await ADAPTERS[provider].countTokens?.({ model, system, history: turns, ...requestTools(), fast: voice,
        maxOutput: voice ? Math.min(model.maxOutputTokens, VOICE_MAX_OUTPUT) : model.maxOutputTokens,
        apiKey, signal: AbortSignal.timeout(15_000) });
      if (count == null || !Number.isSafeInteger(count) || count <= 0) throw new Error("invalid_token_count");
      inputTokens = Math.max(inputTokens, count);
    } catch {
      return json({ error: "video_check_failed", conversationId: conversation.id }, 503);
    }
  }

  if (inputTokens > Math.min(model.contextTokens-model.maxOutputTokens,CONTEXT.maximumInputTokens)) {
    return json({error: videos.length ? "video_too_large" : "context_too_large",conversationId:conversation.id},413);
  }
  const callMetadata = {conversationId:conversation.id,userMessageId,parentRequestId:replyId,provider,operation:"chat" as const,inputEstimate:inputTokens,
    contextTarget,historyDropped:ctx.dropped,retrievedCount:retrieval.count,
    usageContext:usageContext({userMessageId,question,turns:ctx.turns,system,
      toolTokens:runTokens+offeredToolAllowanceTokens+heldToolTokens(),
      offeredToolCount:tools?.length ?? 0,offeredToolSchemaTokens,toolSafetyAllowanceTokens:toolSafetyAllowanceTokens+heldToolSafetyTokens(),
      visualTokens:[...images.values()].flat().length*IMAGE_TOKENS+material.visualTokens,
      hasFiles:material.hasFiles,hasTools:Boolean(tools?.length||run?.steps.length),retry:Boolean(retry),continuation:Boolean(run)})};

  // ---- reservation (live only)
  let maxOutput = orbit ? orbitMaxOutput : voice ? Math.min(model.maxOutputTokens, VOICE_MAX_OUTPUT) : model.maxOutputTokens;
  if (orbit && live) {
    // The answer must fit the turn's $0.15 and 8 calls. Refuse before any charge.
    let spend: TurnSpend;
    try { spend = await turnSpend(); }
    catch { return json({ error: "reserve_failed", conversationId: conversation.id }, 503); }
    try { checkCall(spend, reservationMicros(model, inputTokens, maxOutput)); }
    catch (error) { return json({ error: error instanceof ToolBudgetError && error.code === "orbit_call_limit" ? "orbit_call_limit" : "orbit_turn_budget", conversationId: conversation.id }, 402); }
    if (deadline?.aborted) return json({ error: "orbit_turn_timeout", conversationId: conversation.id }, 504);
    requestId = roundRequestId(replyId, spend.answerRounds + 1);
  }
  if (live) {
    let r = await reserve(user.id, requestId, model.id, "text", reservationMicros(model, inputTokens, maxOutput),callMetadata);
    if (!r.ok && r.reason === "budget" && r.remaining) {
      // Shrink the reply to fit what's left, if that still allows a useful answer.
      const fit = Math.min(maxOutput, maxOutputFor(model, inputTokens, r.remaining));
      if (fit >= 500) {
        maxOutput = fit;
        r = await reserve(user.id, requestId, model.id, "text", reservationMicros(model, inputTokens, maxOutput),callMetadata);
      }
    }
    if (!r.ok) {
      if(r.reason==="budget") await trackEvent(user.id,"allowance_exhausted",{modelId:model.id,provider,live},conversation.id);
      const code = r.reason === "global_stop" ? "paused" : ["budget","trial_expired","fx_not_configured"].includes(r.reason) ? r.reason : "reserve_failed";
      return json({ error: code, conversationId: conversation.id }, code === "budget" ? 402 : 503);
    }
  }

  // ---- retry/edit: only now, with the answer reserved, rewrite the question and drop the reply it replaces.
  // An Orbit retry does this just after its new reply row is saved (below), so a failed save never loses the old reply.
  if (!(orbit && retry) && editQuestionId) {
    const { error } = await supabase.from("messages").update({ content }).eq("id", editQuestionId);
    if (error) {
      if (live) await settle(requestId, "released", 0, undefined, "save_failed");
      return dbError(error, "save_failed");
    }
  }
  if (retryAfterSeq !== null && !orbit) await supabase.from("messages").delete().eq("conversation_id", conversation.id).eq("role", "assistant").gt("seq", retryAfterSeq);

  // ---- placeholder reply row (a tool run keeps adding to the same one), then stream
  const round = (run?.steps.length ?? 0) + 1;
  // #146 PR 7a: which attached files were only partly read, saved with the reply so a reload shows the same note.
  // #146 PR 7b (review round 1, problem 3): in Orbit, a course-only turn reads files too, so it says the same.
  const fileTurn = rows.some((r) => r.attachment_ids?.length) || Boolean(orbit && conversation.course_only);
  // #146 PR 7b (tester round 2, bug 5): an AI that can't read pages read none of them, so "ask about fewer pages" would
  // be wrong advice. A course scan is noticed as course_scan_unread (above); anything else as files_partial (below).
  const pagesRead: PagesRead[] = fileTurn && PDF_INPUT[provider] ? material.visualPages.filter((v) => v.skipped.length).map((v) => ({ file: v.fileName.slice(0, 200), read: v.pages, skipped: v.skipped })) : [];
  // An image left out (above) is said too: the pages note covers PDF pages only.
  if (orbit && fileTurn && ((material.partial && !pagesRead.length) || imagesLeftOut.length)) orbitNotices.push("files_partial");
  // #146 PR 8a: what the student chose for this turn (search, Python, folder). The folder kind marks a folder chat.
  // #146 PR 8b: the plugins it chose, and files from Add from apps (D5). Either makes the chat stay on one AI.
  const orbitPlugins = orbit && orbitChosen.length ? pluginIds.filter((id) => pluginTools([id]).length) : [];
  const orbitKinds: ToolKind[] = [...(searchCall || wantsWeb || web ? ["web_search" as const] : []), ...(orbitChosen.length && codeOn ? ["run_python" as const] : []), ...(orbitChosen.length && folderName ? ["folder" as const] : []),
    ...(orbitPlugins.length ? ["plugin" as const] : []), ...(orbit?.appFiles ? ["app" as const] : [])];
  for (const kind of orbit?.keepKinds ?? []) if (!orbitKinds.includes(kind)) orbitKinds.push(kind);
  // A waiting reply also seals the text the round streams (latestText) and the thinking level its rounds must keep.
  const orbitDetails = (status: ToolTurnDetails["status"], waiting: ToolCall[] = [], finishReason?: ToolFinishReason, latestText = ""): ToolTurnDetails => ({
    version: ORBIT_TOOLS.version, modelId: model.id, provider: model.provider, demo: !live, tools: orbitKinds,
    status, rounds: waiting.length ? round : round - 1, waiting: waiting.map((c) => ({ id: c.id, name: c.name as WaitingCallName, argsHash: callHash(c) })), ...(orbitPlugins.length ? { plugins: orbitPlugins } : {}),
    ...(waiting.length ? { steps: stepsHash(run?.steps ?? []), textHash: roundTextHash(latestText, waiting), ...(orbit?.thinkingLevel && !voice ? { thinkingLevel: orbit.thinkingLevel } : {}) } : {}),
    notices: [...new Set<ToolNotice>([...orbitNotices, ...(toolContextCompacted ? ["results_shortened" as const] : [])])], ...(searchState ? { search: searchState } : {}),
    ...(finishReason ? { finishReason } : {}), ...(pagesRead.length ? { pagesRead } : {}),
  });
  if (run) {
    await supabase.from("messages").update({ model_id: model.id, status: "partial", ...(orbit ? { orbit_details: orbitDetails("running") } : {}) }).eq("id", replyId);
  } else {
    const placeholder = await supabase
      .from("messages")
      .insert({ id: replyId, conversation_id: conversation.id, user_id: user.id, role: "assistant", content: "", model_id: model.id, status: "partial", ...(orbit ? { orbit_details: orbitDetails("running") } : {}) })
      .select("id")
      .single();
    // Second-model note 3 (#146 PR 8b): an Orbit turn whose reply row can't be saved is refused, with its reservation
    // given back. A retry's old reply (and the chat's plugin, app or folder marker on it) hasn't been touched yet.
    if (orbit && (placeholder.error || !placeholder.data)) {
      // Second-model check (#146 PR 8b, finding 2): an insert can commit and still report an error. That row is
      // removed again, so no empty unfinished reply is left next to the old one. Only IDs and the code are logged.
      const removed = await supabase.from("messages").delete().eq("id", replyId).eq("conversation_id", conversation.id).eq("user_id", user.id);
      if (removed.error) console.error("[orbit] unsaved reply not removed", { conversationId: conversation.id, replyId, code: removed.error.code ?? "unknown" });
      if (live) await settle(requestId, "released", 0, undefined, "save_failed");
      return json({ error: "save_failed", conversationId: conversation.id }, 503);
    }
  }
  if (orbit && retry) {
    // #146 PR 8c (item 36): exactly the replies after the newest question, with the delete's error checked, still only
    // once the answer is reserved. The new reply row (saved above, carrying the chat's private kinds) is not among them.
    // On failure that row is removed again, the reservation given back and the turn refused; the old question and
    // reply stay as they were. If the row can't be removed it stays as an unfinished reply that keeps the chat's kinds.
    const target = input.orbitRetry!;
    const ok = await replaceForRetry(supabase, user.id, conversation.id, target, orbitEdit ? { content, web: editSearch !== undefined ? editSearch : null } : undefined);
    if (!ok) {
      if (!run) {
        const removed = await supabase.from("messages").delete().eq("id", replyId).eq("conversation_id", conversation.id).eq("user_id", user.id);
        if (removed.error) console.error("[orbit] retry reply not removed", { conversationId: conversation.id, replyId, code: removed.error.code ?? "unknown" });
      }
      if (live) await settle(requestId, "released", 0, undefined, "save_failed");
      return json({ error: "save_failed", conversationId: conversation.id }, 503);
    }
  }
  // Second-model check (#146 PR 8b, finding 1): the Orbit study mode is saved only once the turn is committed (its
  // reply row saved and, for a retry, the old replies replaced), so a turn refused above leaves the saved mode as it was.
  if (orbitModeToSave) await supabase.from("conversations").update({ mode: orbitModeToSave }).eq("id", conversation.id).eq("user_id", user.id);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try { await streamTurn(controller); }
      finally { if (orbit) await orbit.afterStream(); }
    },
  });
  async function streamTurn(controller: ReadableStreamDefaultController) {
      let clientGone = false;
      const send = (ev: object) => {
        if (clientGone) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(ev) + "\n"));
        } catch {
          clientGone = true;
        }
      };
      request.signal.addEventListener("abort", () => (clientGone = true));

      send({
        t: "meta", conversationId: conversation.id, title: conversation.title, userMessageId, replyId, modelId: model.id,
        dropped: ctx.dropped || orbitHistoryGap, toolContextCompacted, summaryIncomplete, summarized: Boolean(ctx.dropped && summary && !orbitHistoryGap), mode: conversation.mode, courseOnly: conversation.course_only,
        attachmentIds: linked, ...(webSkipped ? { webSkipped: true } : {}), ...(orbit ? { orbit: true, notices: orbitDetails("running").notices, demo: !live, details: orbitDetails("running") } : {}),
      });

      let text = priorText;
      let shown = priorText; // what the student actually saw (if they pressed Stop)
      let usage: Usage | undefined;
      let finish:FinishReason="stop";
      const calls: ToolCall[] = [];
      let failure: ProviderError | null = null;
      // Finding 2: a tool call made anyway while tools are withheld is never run; the reply ends unfinished.
      const held = Boolean(heldTools());
      let strayCall = false;
      try {
        const events = live
          ? ADAPTERS[provider].stream({ model, system, history: turns, maxOutput, apiKey: apiKey!, signal: deadline ?? AbortSignal.timeout(240_000), ...requestTools(), fast: voice, cacheKey: cacheKeyFor(user.id, conversation.id), ...(orbit?.thinkingLevel && !voice ? { thinkingLevel: orbit.thinkingLevel } : {}) })
          : mockStream(model.label, history, ctx.dropped, allSources, conversation.mode);
        for await (const ev of events) {
          if (ev.delta) {
            // Later rounds of a tool run continue the same reply, as a new paragraph.
            const v = text && text === priorText && !/\s$/.test(text) ? `\n\n${ev.delta}` : ev.delta;
            text += v;
            if (!clientGone) shown = text;
            send({ t: "delta", v });
          }
          // Orbit keeps only calls to the tools it offered (#146 PR 8a); the four chats are unchanged.
          if (ev.toolCall && held) strayCall = true;
          if (ev.toolCall && tools && calls.length < MAX_CALLS_PER_STEP && (!orbit || tools.some((t) => t.name === ev.toolCall!.name))) calls.push(ev.toolCall);
          if (ev.usage) usage = ev.usage;
          if(ev.finish) finish=ev.finish;
          // If the student stopped, keep reading (server-side) so the provider reports real usage and we charge
          // the actual cost instead of the full reservation.
        }
      } catch (e) {
        failure = e instanceof ProviderError ? e : new ProviderError((e as Error)?.name === "TimeoutError" ? "timeout" : "unknown", undefined, true);
        console.error("[chat] provider stream failed", { requestId, provider, modelId:model.id, code:failure.code, status:failure.status, started:failure.started });
      }

      if(!failure && finish==="blocked" && !text.trim()) text="The model did not provide an answer to this request.";
      const stopped = clientGone && !failure;
      const finalText = stopped ? shown : text;
      if (held && finish === "tool_calls") strayCall = true;
      const incomplete=finish==="length" || finish==="unknown" || strayCall;
      const wantsTools = !failure && !stopped && !incomplete && finish!=="blocked" && calls.length > 0;
      let status = failure ? "error" : stopped || wantsTools || incomplete ? "partial" : "complete";
      // References only point at passages that were really sent: made-up [S#] markers are removed from the saved text.
      // Quiz results: the server keeps the score; the marker lines are removed from the saved answer.
      // Memories: [[remember: …]] lines are saved (only when the student turned memory on) and removed from the answer.
      // Related follow-ups: read from the reply, then re-attached in one canonical line to a complete web answer only.
      const related = parseRelated(finalText);
      const replyText = hideRelatedMarkers(finalText, true);
      const study = conversation.mode === "quiz" ? parseStudyCards(replyText) : null;
      const remember = parseRemember(study?.clean ?? replyText);
      const quiz = conversation.mode === "quiz" ? parseQuiz(remember.clean) : null;
      const cleanedReply = quiz ? quiz.clean : remember.clean;
      let savedText = stripInventedCitations(status === "complete" ? normalizeQuizOutput(cleanedReply) : cleanedReply, allSources);
      if(status==="complete"&&activeStudyInstructions&&!hasInteractiveStudySet(savedText,activeStudyInstructions.format,activeStudyInstructions.count)){
        status="error";
        savedText=STUDY_WIDGET_ERROR_TEXT; // A plain front is not a usable flashcard; the student can retry the same turn.
      }
      if (status === "complete" && webBlock && !voice && related.questions.length) savedText = `${savedText}\n\n${relatedMarker(related.questions)}`;
      const sources = citedSources(savedText, allSources);
      const ground = grounding(allSources, sources);
      // The same details are saved and streamed, so the live reply matches the reloaded one (chip, "didn't finish").
      // A cut-off reply keeps why it stopped, so a reload shows "reached its length limit" and Continue (review round 2).
      const savedFinish: ToolFinishReason | undefined = !failure && !stopped && status === "partial" && (finish === "length" || finish === "unknown") ? finish : !failure && !stopped && strayCall ? "unknown" : undefined;
      const roundText = text.slice(priorText.length).trim(); // what the tool_calls event below sends
      const savedDetails = orbit ? orbitDetails(failure ? "failed" : wantsTools ? "waiting" : status === "complete" ? "complete" : "partial", wantsTools ? calls : [], savedFinish, roundText) : null;
      await supabase.from("messages").update({ content: savedText, status, ...(study?.cards.length && status==="complete" ? {study_cards:study.cards}:{}), sources: ground === "none" ? null : sources,
        ...(savedDetails ? { orbit_details: savedDetails } : {}) }).eq("id", replyId);
      if (orbit && status === "complete") await supabase.from("conversations").update({ model_id: model.id }).eq("id", conversation.id);
      await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversation.id);
      if (quiz?.results.length && status==="complete" && finish!=="blocked") {
        quizState = applyResults(quizState, quiz.results);
        await supabase.from("conversations").update({ quiz_state: quizState }).eq("id", conversation.id);
      }
      let remembered: Memory[] = [];
      // #146 PR 8a: Orbit saves no memory automatically from a chat that has used the student's folder (this turn or before).
      // #146 PR 8b: nor from one that has used a plugin or files from Add from apps (this turn or before).
      if (personal.profile?.memory_enabled && (!orbit || live) && !(orbit && (folderName || orbit.folderChat || orbit.appFiles || orbit.keepKinds?.length || orbitPlugins.length)) && remember.saved.length && status==="complete" && finish!=="blocked") {
        remembered = await saveMemories(supabase, user.id, conversation.id, personal.memories, remember.saved);
      }
      // File activity shown under the reply (needs migration 0004; skipped quietly if it hasn't been run).
      if (run) await supabase.from("messages").update({ tool_log: toolLog(run.steps, toolContextCompacted) }).eq("id", replyId);

      if (live) {
        if (usage) await settle(requestId, "settled", costMicros(model, usage), usage, failure?.code, {latencyMs:Date.now()-startedAt,finishReason:finish,qualityVersion:RESPONSE_QUALITY_VERSION,requestedToolCount:calls.length});
        else if (failure && failureState(failure) === "released" && text.length === priorText.length) await settle(requestId, "released", 0, undefined, failure.code);
        else await settle(requestId, "uncertain", 0, undefined, failure?.code ?? "no_usage");
      }

      await trackEvent(user.id,"response_completed",{modelId:model.id,provider,live,status,latencyMs:Date.now()-startedAt},conversation.id,`response:${requestId}`);
      for(const feature of [conversation.mode!=="chat"?conversation.mode:null,tools?.length?"tools":null,wantsWeb?"web_search":null].filter(Boolean)) {
        await trackEvent(user.id,"feature_used",{feature:feature!,provider,live},conversation.id,`feature:${requestId}:${feature}`);
      }
      const streamedDetails = savedDetails ? { details: savedDetails } : {};
      if (failure) send({ t: "error", code: failure.code, ...streamedDetails });
      else if (wantsTools) send({ t: "tool_calls", replyId, text: roundText, calls, ...streamedDetails });
      else send({ t: "done", status, finishReason:finish, sources, grounding: ground, content: savedText, ...(orbit ? { notices: orbitDetails("complete").notices, ...(searchState ? { search: searchState } : {}), ...streamedDetails } : {}), ...(status==="error"?{error:STUDY_WIDGET_ERROR_TEXT}:{}), ...(conversation.mode === "quiz" ? { quiz: quizState } : {}), ...(remembered.length ? { remembered } : {}) });
      try {
        controller.close();
      } catch {}
  }

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function withoutRelated(m: Row): Row {
  if (m.role !== "assistant" || !m.content) return m;
  const content = hideRelatedMarkers(m.content, true);
  return content === m.content ? m : { ...m, content: content.trimEnd() };
}

// Demo mode (LIVE_MODELS not "on"): a fake streamed reply, no provider call, no cost.
async function* mockStream(label: string, history: ChatTurn[], dropped: boolean, sources: Source[], mode: string): AsyncGenerator<StreamEvent> {
  const lastUser = [...history].reverse().find((m) => m.role === "user")?.content ?? "";
  const reply =
    `(${label} demo reply${mode !== "chat" ? `, ${mode} mode` : ""}) You said: "${lastUser.slice(0, 200)}". ` +
    `This chat has ${history.length} message${history.length === 1 ? "" : "s"} of history` +
    (dropped ? ", but older ones didn't fit and weren't sent." : ".") +
    (sources.length ? ` I found ${sources.length} matching passage${sources.length === 1 ? "" : "s"} in your files, e.g. ${sources[0].label} [S1].` : "") +
    " Real answers appear once this app's API key is set and LIVE_MODELS=on.";
  for (const w of reply.split(/(\s+)/)) {
    await new Promise((r) => setTimeout(r, 15));
    yield { delta: w };
  }
}
