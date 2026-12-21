import { claimStudyStart,checkStudyContinuation,loadStudyInstructions } from "@/lib/courses/study-start";
import { parseStudyCards } from "@/lib/courses/quiz";
import { normalizeQuizOutput,hasInteractiveStudySet,STUDY_WIDGET_ERROR_TEXT } from "@/lib/courses/quiz-output";
import { failureState } from "@/lib/billing/outcome";
import { conversationScope } from "@/lib/courses/conversation-scope";
import { courseContext } from "@/lib/courses/context";
import { RESPONSE_QUALITY_VERSION } from "@/config/quality";
import { fitToolContext } from "@/lib/chat/tool-context";
import { CONTEXT } from "@/config/context";
import { MAX_MESSAGE_ATTACHMENTS as MAX_ATTACHMENTS } from "@/config/files";
import { trackEvent } from "@/lib/analytics/events";
import { usageContext } from '@/lib/analytics/context';
import { retrieveRelevant } from "@/lib/chat/retrieval";
import { randomUUID, createHash } from "node:crypto";
import { FOLDER_ACCESS, PDF_INPUT, getModel, isProvider } from "@/config/models";
import { dbError, isUuid, json, requireAppUser } from "@/lib/api";
import { youtubeLinks } from "@/lib/connectors/youtube";
import { isProviderDisabled, overRateLimit, reserve, settle } from "@/lib/billing/budget";
import { buildEconomicContext, economicInputBudget, costMicros, estimateTokens, maxOutputFor, reservationMicros, STUDY_MODES, systemPrompt, type StudyMode } from "@/lib/chat/context";
import { citedSources, gatherMaterial, grounding, IMAGE_TOKENS, loadImages, MAX_IMAGES, stripInventedCitations, type Source } from "@/lib/chat/material";
import { SUMMARY_TOKENS, updateSummary } from "@/lib/chat/summary";
import { SEARCH_TOOLS, SEARCH_PROMPT, requestedSearch } from "@/lib/search/tools";
import { WEB_SEARCH } from "@/config/search";
import { domainOf, searchKey, searchQuery, webSearch, type WebResult } from "@/lib/search/web";
import { applyResults, mergeQuiz, parseQuiz, quizContext, type QuizState } from "@/lib/chat/quiz";
import { hideRelatedMarkers, parseRelated, relatedMarker } from "@/lib/chat/related";
import { ADAPTERS, apiKeyFor, liveFor } from "@/lib/providers";
import { ProviderError, type ChatTurn, type StreamEvent, type ToolCall, type Usage, type FinishReason } from "@/lib/providers/types";
import { FOLDER_TOOLS, folderPrompt, MAX_CALLS_PER_STEP, MAX_TOOL_STEPS } from "@/lib/folder/tools";
import { CODE_TOOLS, codePrompt } from "@/lib/code/tools";
import { isPluginId, pluginPrompt, pluginTools, type PluginId } from "@/lib/plugins/catalog";
import { skillsPrompt } from "@/lib/plugins/skills";
import { loadPersonal, relevantMemories, parseRemember, personalPrompt, saveMemories, type Memory } from "@/lib/profile/personal";
import { parseSteps, toolLog, type Step } from "@/lib/folder/run";

// POST /api/chat — auth → ownership → gates → context (+ course material, images, summary) → reserve → stream → reconcile → save.
// Body: { provider, modelId, content, conversationId?, projectId?, retry?, edit? (with retry: replace the last question), attachmentIds?, mode?, courseOnly?, folder?, run? }
//   folder: { name } — the student connected a folder in the browser, so the model gets file tools.
//   plugins: ["github", …] — installed, connected plugins (their tools run in the browser, like folder tools).
//   skills: [{ name, description, instructions }] — the student's installed skills (Plugins → Skills).
//   voice: true — voice conversation: short, speakable answers (the browser reads them aloud).
//   code: true — the browser can run Python (lib/code/runner.ts), so the model gets run_python.
//   run: { replyId, steps } — continue a reply after the browser ran the model's tool calls (see lib/folder/run.ts).
// Response: newline-delimited JSON events: meta, delta…, then done (with cited sources), tool_calls (browser runs
// them, then calls again with run), or error.
export const maxDuration = 300;
/** Short, opaque cache scope per chat. OpenAI rejects prompt_cache_key values over 64 characters (two UUIDs are 79). */
const cacheKeyFor = (userId: string, conversationId: string) =>
  `orbit-${createHash("sha256").update(`${userId}:${conversationId}`).digest("base64url").slice(0, 32)}`;
const VOICE_MAX_OUTPUT = 1_200; // spoken answers are short; a smaller cap also means a smaller reservation

type Body = {
  provider?: unknown; homeProvider?: unknown; modelId?: unknown; content?: unknown; conversationId?: unknown; projectId?: unknown; retry?: unknown;
  attachmentIds?: unknown; mode?: unknown; courseOnly?: unknown; folder?: unknown; run?: unknown; web?: unknown; code?: unknown; voice?: unknown;
  plugins?: unknown; skills?: unknown; mentions?: unknown; startQuiz?: unknown;
};
type Row = { id: string; seq: number; role: "user" | "assistant"; content: string; status: string; kind: string; attachment_ids: string[] | null; model_id: string | null };

export async function POST(request: Request): Promise<Response> {
  const startedAt = Date.now();
  const auth = await requireAppUser();
  if ("error" in auth) return auth.error;
  const { user, supabase } = auth;

  const body = (await request.json().catch(() => null)) as Body | null;
  if (!body || !isProvider(body.provider)) return json({ error: "bad_request" }, 400);
  const provider = body.provider;
  if(body.homeProvider!==undefined && !isProvider(body.homeProvider)) return json({error:"bad_request"},400);
  const homeProvider = isProvider(body.homeProvider)?body.homeProvider:provider;
  // Each app answers only with its own models (product decision, Oct 19 2026).
  if (homeProvider !== provider) return json({ error: "unknown_model" }, 400);
  const model = getModel(typeof body.modelId === "string" ? body.modelId : undefined);
  if (!model || !model.enabled || model.provider !== provider) return json({ error: "unknown_model" }, 400);
  const retry = body.retry === true;
  const edit = retry && (body as { edit?: unknown }).edit === true; // retry with the last question rewritten (Edit message)

  // ---- folder tools + tool-run continuation
  const folderName =
    FOLDER_ACCESS[provider] && body.folder && typeof body.folder === "object" && typeof (body.folder as { name?: unknown }).name === "string"
      ? (body.folder as { name: string }).name.replace(/[\r\n"]/g, " ").trim().slice(0, 100) || "folder"
      : null;
  let run: { replyId: string; steps: Step[] } | null = null;
  if (body.run !== undefined) {
    const r = body.run as { replyId?: unknown; steps?: unknown } | null;
    const steps = parseSteps(r?.steps);
    if (!r || !isUuid(r.replyId) || !steps || !isUuid(body.conversationId) || retry) return json({ error: "bad_request" }, 400);
    run = { replyId: r.replyId, steps };
  }
  const content = typeof body.content === "string" ? body.content.trim() : "";
  const attachmentIds = Array.isArray(body.attachmentIds) ? body.attachmentIds.filter(isUuid).slice(0, MAX_ATTACHMENTS) : [];
  if (!run && !retry && !content && !attachmentIds.length) return json({ error: "empty_message" }, 400);
  if (content.length > CONTEXT.maximumMessageChars) return json({ error: "message_too_long" }, 400);

  // ---- conversation (RLS: only the user's own rows are visible or writable)
  let conversation: { id: string; title: string; provider: string; project_id: string | null; section_folder_id: string | null; section_unavailable: boolean; mode: string; study_config: unknown | null; course_only: boolean; summary: string | null; summary_upto: number | null };
  const convCols = "id, title, provider, project_id, section_folder_id, section_unavailable, mode, study_config, course_only, summary, summary_upto, orbit_mode";
  if (isUuid(body.conversationId)) {
    const { data, error } = await supabase.from("conversations").select(convCols).eq("id", body.conversationId).maybeSingle();
    if (error) return dbError(error, "load_failed");
    if (!data) return json({ error: "not_found" }, 404);
    if (data.orbit_mode) return json({ error: "bad_request" }, 400); // Orbit chats always use the voting endpoint.
    // Conversation owner/app is stable for the sidebar; generation provider may change explicitly.
    conversation = data;
  } else {
    if (retry) return json({ error: "bad_request" }, 400);
    const projectId = isUuid(body.projectId) ? body.projectId : null;
    // Another student's folder (or a missing one) is "not found", before anything is written or reserved.
    if (projectId) {
      const owned = await supabase.from("projects").select("id").eq("id", projectId).eq("user_id", user.id).maybeSingle();
      if (owned.error) return dbError(owned.error, "load_failed");
      if (!owned.data) return json({ error: "not_found" }, 404);
    }
    const { data, error } = await supabase
      .from("conversations")
      .insert({ user_id: user.id, provider:homeProvider, model_id: model.id, title: (content || "Files").slice(0, 60), project_id: projectId })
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
  if (typeof body.mode === "string" && (STUDY_MODES as string[]).includes(body.mode)) settings.mode = conversation.mode = body.mode;
  if (typeof body.courseOnly === "boolean") settings.course_only = conversation.course_only = body.courseOnly;
  await supabase.from("conversations").update(settings).eq("id", conversation.id);

  // ---- attachments: only the student's own, not-yet-used uploads; they now belong to this chat
  let linked: string[] = [];
  if (attachmentIds.length && !retry && !run) {
    const { data } = await supabase.from("files").select("id").in("id", attachmentIds).is("project_id", null).is("conversation_id", null);
    linked = (data ?? []).map((f) => f.id as string);
    if (linked.length) await supabase.from("files").update({ conversation_id: conversation.id }).in("id", linked);
  }

  // ---- the student's message (or, on retry, drop the failed reply and reuse the last question)
  let userMessageId: string;
  let toolContextWasCompacted = false;
  let priorText = ""; // reply text from earlier rounds of a tool run
  if (run) {
    const { data: msgs } = await supabase.from("messages").select("id, role, seq, content, model_id").eq("conversation_id", conversation.id).order("seq");
    const list = msgs ?? [];
    const reply = list.at(-1);
    const lastUser = [...list].reverse().find((m) => m.role === "user");
    // Only the newest reply can be continued.
    if (!reply || reply.id !== run.replyId || reply.role !== "assistant" || !lastUser || (reply.model_id && reply.model_id!==model.id)) return json({ error: "bad_request" }, 400);
    userMessageId = lastUser.id;
    priorText = reply.content ?? "";
    // Optional activity storage (migration 0004): its absence must not break a valid continuation.
    const { data: previousActivity } = await supabase.from("messages").select("tool_log").eq("id", reply.id).maybeSingle();
    toolContextWasCompacted = Array.isArray(previousActivity?.tool_log) && previousActivity.tool_log.some((entry: { contextLimited?: boolean } | null) => entry?.contextLimited === true);
  } else if (retry) {
    const { data: msgs } = await supabase.from("messages").select("id, role, seq").eq("conversation_id", conversation.id).eq("kind", "text").order("seq");
    const lastUser = [...(msgs ?? [])].reverse().find((m) => m.role === "user");
    if (!lastUser) return json({ error: "nothing_to_retry" }, 400);
    await supabase.from("messages").delete().eq("conversation_id", conversation.id).eq("role", "assistant").gt("seq", lastUser.seq);
    if (edit && content) {
      const { error } = await supabase.from("messages").update({ content }).eq("id", lastUser.id);
      if (error) return dbError(error, "save_failed");
    }
    userMessageId = lastUser.id;
  } else {
    const { data, error } = await supabase
      .from("messages")
      .insert({ conversation_id: conversation.id, user_id: user.id, role: "user", content, attachment_ids: linked })
      .select("id")
      .single();
    if (error || !data) return dbError(error, "save_failed");
    userMessageId = data.id;
    await trackEvent(user.id,"message_sent",{modelId:model.id,provider,mode:conversation.mode,live:liveFor(provider)},conversation.id,`message:${data.id}`);
  }

  // Profile + memories load in parallel with the rest (they don't depend on it).
  const personalP = loadPersonal(supabase);
  const voice = body.voice === true; // voice conversation: quick, short, no tools

  // ---- history
  const { data: rawRows } = await supabase
    .from("messages")
    .select("id, seq, role, content, status, kind, attachment_ids, model_id")
    .eq("conversation_id", conversation.id)
    .order("seq");
  // Saved replies keep their hidden "Related" line (lib/chat/related.ts); it never goes back to a model, a summary or
  // retrieval, all of which read these rows.
  const rows = ((rawRows ?? []) as Row[]).map(withoutRelated).filter(
    (m) => m.kind === "text" && m.status !== "error" && m.id !== run?.replyId && (m.content || m.attachment_ids?.length),
  );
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
  const attachmentImageCandidates = [...new Set(rows.flatMap(r => r.attachment_ids ?? []))];
  const { data: imageFiles } = attachmentImageCandidates.length
    ? await supabase.from("files").select("id").in("id", attachmentImageCandidates).eq("kind", "image")
    : { data: [] };
  const imageCount = Math.min(MAX_IMAGES, imageFiles?.length ?? 0);
  const largeMaterialTask = /\b(summari[sz]e|review|compare|entire|whole)\b/i.test(question);
  const material = await gatherMaterial(supabase, {
    conversationId: conversation.id, projectId: project?.course_data ? null : contextProjectId, parentFileId: parentSyllabusId, parentProjectId: project?.parent_course_id ?? (project?.course_data ? contextProjectId : null), question,
    newAttachmentIds: retry ? rows.at(-1)?.attachment_ids ?? [] : linked,
    pdfInput: PDF_INPUT[provider], imageSlots: Math.max(0, MAX_IMAGES - imageCount),
    tokenBudget: largeMaterialTask ? CONTEXT.largeTaskMaterialTokens : CONTEXT.materialTokens,
    referencedAttachmentIds: [...rows].reverse().find(r => r.role === "user" && r.attachment_ids?.length)?.attachment_ids ?? [],
    previousQuestion: rows.filter((m) => m.role === "user").at(-2)?.content,
  });

  const live = liveFor(provider);
  const requestId = randomUUID();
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
  const wantsWeb = (body.web === true || Boolean(searchCall)) && !conversation.course_only;
  let currentSearch = false;
  let previousWeb: SavedSearch | null = null;
  {
    const { data: saved, error: savedErr } = await supabase.from("messages").select("id, seq, role, web_results").eq("conversation_id", conversation.id).order("seq");
    if (!savedErr) {
      const asked = (saved ?? []).filter((m) => m.role === "user");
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
      const searchHex = createHash("sha256").update(`web-search:${user.id}:${userMessageId}`).digest("hex").slice(0,32);
      const searchId = `${searchHex.slice(0,8)}-${searchHex.slice(8,12)}-${searchHex.slice(12,16)}-${searchHex.slice(16,20)}-${searchHex.slice(20)}`;
      const cost = Math.ceil(WEB_SEARCH.pricePerSearch * 1_000_000);
      const r = await reserve(user.id, searchId, "web-search", "text", cost, {conversationId:conversation.id,userMessageId,provider:"tavily",operation:"search",unitCostUsdMicros:cost,apiModel:"basic",unitType:"request",units:1,costBasis:"estimated"});
      if (!r.ok) return json({ error: r.reason === "budget" ? "budget" : r.reason === "global_stop" ? "paused" : r.reason === "duplicate" ? "search_in_progress" : "reserve_failed", conversationId: conversation.id }, r.reason === "budget" ? 402 : r.reason === "duplicate" ? 409 : 503);
      try {
        const results = await webSearch(query, key, AbortSignal.any([request.signal,AbortSignal.timeout(20_000)]));
        await settle(searchId, "settled", cost);
        const earlier = searchCall && previousWeb && !previousWeb.failed ? previousWeb : null;
        web = { query, results:[...(earlier?.results ?? []),...results], at: new Date().toISOString(),
          ...(earlier?.results.length ? {earlier:{count:earlier.results.length,at:earlier.at}} : {}) };
        currentSearch = true;
        const savedSearch = await supabase.from("messages").update({ web_results: web }).eq("id", userMessageId).select("id").maybeSingle();
        if (savedSearch.error || !savedSearch.data) return json({error:"search_save_failed",conversationId:conversation.id},503);
        if (!results.length) webNotes.push(`A web search for "${query}" found nothing. Say so, and answer from what you know, clearly marked as not from a search.`);
      } catch {
        await settle(searchId, "uncertain", 0, undefined, "search_failed");
        // Remember the failed attempt too: later Python/tool rounds must not silently buy another search.
        web = {query,results:[],at:new Date().toISOString(),failed:true};
        currentSearch = true;
        const savedFailure = await supabase.from("messages").update({web_results:web}).eq("id",userMessageId).select("id").maybeSingle();
        if (savedFailure.error || !savedFailure.data) return json({error:"search_save_failed",conversationId:conversation.id},503);
      }
    }
  }
  if (request.signal.aborted) return json({error:"cancelled",conversationId:conversation.id},499);
  if (web?.failed) webNotes.push("The web search failed this time. Say so in one sentence, and answer from what you know, clearly marked as not from a search.");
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
  const allSources = [...material.sources, ...webSources];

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
    hasFiles: material.hasFiles, unreadable: material.unreadable, notes: [...material.notes, ...webNotes], web: webBlock,
    voice,
  };
  const stepsUsed = run?.steps.length ?? 0;
  const codeOn = body.code === true;
  // Installed + connected plugins (Plugins page) and installed skills; the browser runs plugin tools with the student's sign-in.
  const pluginIds = FOLDER_ACCESS[provider] && Array.isArray(body.plugins) ? [...new Set(body.plugins.filter(isPluginId))] : [];
  const skillText = skillsPrompt(body.skills);
  const automaticSearch = live && Boolean(searchKey()) && !conversation.course_only && !voice && !currentSearch && !searchCall;
  const offered = [...(automaticSearch ? SEARCH_TOOLS : []), ...(codeOn ? CODE_TOOLS : []), ...(folderName ? FOLDER_TOOLS : []), ...pluginTools(pluginIds)];
  const tools = offered.length && stepsUsed < MAX_TOOL_STEPS && !voice ? offered : undefined;
  const offeredToolSchemaTokens = tools ? estimateTokens(JSON.stringify(tools)) : 0;
  const toolSafetyAllowanceTokens = tools ? 400 : 0;
  const offeredToolAllowanceTokens = offeredToolSchemaTokens + toolSafetyAllowanceTokens;
  const folderText = [
    (automaticSearch && tools) || searchCall ? SEARCH_PROMPT + (searchCall ? " The search for this question has already been attempted. Do not request another search; use its results or disclose its failure." : "") : "",
    codeOn && tools ? codePrompt(material.dataFiles) : "",
    folderName && !voice ? folderPrompt(folderName, MAX_TOOL_STEPS - stepsUsed) : "",
    pluginIds.length && tools ? pluginPrompt(pluginIds, Array.isArray(body.mentions) ? body.mentions.filter((m): m is PluginId => isPluginId(m) && pluginIds.includes(m)) : []) : "",
    skillText,
  ].filter(Boolean).join("\n\n");
  const inputCeiling = Math.min(model.contextTokens - model.maxOutputTokens, CONTEXT.maximumInputTokens);
  const fixedTokens = estimateTokens([systemPrompt(promptBase), activeStudyInstructions?.prompt, folderText].filter(Boolean).join("\n\n")) + imageCount * IMAGE_TOKENS + material.visualTokens + offeredToolAllowanceTokens;
  // Tool evidence shares the same allowance as the question, instructions, summary and history.
  // Always protect the newest question; large tool results are excerpted automatically before history selection.
  const toolBudget = Math.max(0, Math.min(CONTEXT.toolInputTokens, inputCeiling - fixedTokens - estimateTokens(question) - SUMMARY_TOKENS - CONTEXT.retrievalTokens - CONTEXT.toolSafetyTokens));
  const toolContext = fitToolContext(run?.steps ?? [], toolBudget);
  if (!toolContext) return json({ error: "context_too_large", conversationId: conversation.id }, 413);
  const toolContextCompacted = toolContextWasCompacted || toolContext.compacted;
  const runTurns = toolContext.turns;
  const runTokens = toolContext.tokens;
  const baseTokens = fixedTokens + runTokens;
  const contextTarget = economicInputBudget(history, baseTokens + SUMMARY_TOKENS + CONTEXT.retrievalTokens,
    model.contextTokens - model.maxOutputTokens, Boolean(tools || largeMaterialTask && material.hasFiles || material.visualTokens));
  const ctx = buildEconomicContext(history, Math.max(0, contextTarget - baseTokens - SUMMARY_TOKENS - CONTEXT.retrievalTokens));

  // ---- long chat: fold messages that no longer fit into a running summary (live only; charged like any call).
  // The summary is only sent when older messages are actually left out (a bigger model may see them all).
  let summary: string | null = null;
  if (ctx.dropped) {
    summary = conversation.summary;
    const droppedRows = rows.slice(0, rows.length - ctx.turns.length);
    if (live && apiKey) {
      const ids = [...new Set(droppedRows.flatMap((r) => r.attachment_ids ?? []))];
      const names = new Map<string, string>();
      if (ids.length) {
        const { data: f } = await supabase.from("files").select("id, name").in("id", ids);
        for (const x of f ?? []) names.set(x.id as string, x.name as string);
      }
      summary = await updateSummary({
        supabase, userId: user.id, conversationId: conversation.id, userMessageId, provider, apiKey,
        existing: conversation.summary, existingUpto: conversation.summary_upto,
        dropped: droppedRows.map((r) => ({ ...r, files: (r.attachment_ids ?? []).map((id) => names.get(id)).filter((n): n is string => Boolean(n)) })),
      });
    }
  }

  const keptIds = new Set(rows.slice(rows.length-ctx.turns.length).map(r=>r.id));
  const retrieval = live && (ctx.dropped || personal.memories.length>12) ? await retrieveRelevant({supabase,userId:user.id,conversationId:conversation.id,userMessageId,
    enabled:Boolean(personal.profile?.memory_enabled),query:question,excluded:new Set([...keptIds,...selectedMemories.map(m=>m.id)]),memories:personal.memories,
    sources:[...(summary ? [{id:conversation.id,kind:"summary" as const,content:summary}] : []),
      ...rows.filter(r=>!keptIds.has(r.id)).reverse().map(r=>({id:r.id,kind:"message" as const,content:r.content}))]}) : {block:"",count:0};
  if (retrieval.count) await trackEvent(user.id,"context_retrieved",{count:retrieval.count,live},conversation.id,`retrieved:${requestId}`);
  // Disclose incomplete summary coverage, including budget failures and gradual backlog processing.
  let summaryIncomplete = false;
  if (ctx.dropped) {
    const {data: checkpoint} = await supabase.from("conversations").select("summary_upto").eq("id",conversation.id).maybeSingle();
    const lastDropped = rows[rows.length-ctx.turns.length-1]?.seq;
    summaryIncomplete = lastDropped!=null && (checkpoint?.summary_upto==null || checkpoint.summary_upto<lastDropped);
  }

  // ---- images on the kept turns go to the vision model
  const keptRows = rows.slice(rows.length - ctx.turns.length);
  const images = await loadImages(supabase, keptRows.map((r, i) => ({ messageIndex: i, ids: r.attachment_ids ?? [] })).filter((m) => m.ids.length));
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

  const system = [systemPrompt({ ...promptBase, summary, retrieved:retrieval.block }), activeStudyInstructions?.prompt, folderText].filter(Boolean).join("\n\n");
  // Tool definitions count as input too (~1.5k tokens for all of them).
  let inputTokens = ctx.tokens + runTokens + offeredToolAllowanceTokens + estimateTokens(system) + [...images.values()].flat().length * IMAGE_TOKENS + material.visualTokens;
  // Video duration cannot be inferred from a URL. Count the complete request before paid generation;
  // fail closed on unavailable/malformed counts rather than fall back to a fixed-duration estimate.
  if (videos.length && live && apiKey) {
    try {
      const count = await ADAPTERS[provider].countTokens?.({ model, system, history: turns, tools, fast: voice,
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
  const callMetadata = {conversationId:conversation.id,userMessageId,provider,operation:"chat" as const,inputEstimate:inputTokens,
    contextTarget,historyDropped:ctx.dropped,retrievedCount:retrieval.count,
    usageContext:usageContext({userMessageId,question,turns:ctx.turns,system,
      toolTokens:runTokens+offeredToolAllowanceTokens,
      offeredToolCount:tools?.length ?? 0,offeredToolSchemaTokens,toolSafetyAllowanceTokens,
      visualTokens:[...images.values()].flat().length*IMAGE_TOKENS+material.visualTokens,
      hasFiles:material.hasFiles,hasTools:Boolean(tools?.length||run?.steps.length),retry:Boolean(retry),continuation:Boolean(run)})};

  // ---- reservation (live only)
  let maxOutput = voice ? Math.min(model.maxOutputTokens, VOICE_MAX_OUTPUT) : model.maxOutputTokens;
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

  // ---- placeholder reply row (a tool run keeps adding to the same one), then stream
  let replyId: string;
  if (run) {
    replyId = run.replyId;
    await supabase.from("messages").update({ model_id: model.id, status: "partial" }).eq("id", replyId);
  } else {
    const { data: replyRow } = await supabase
      .from("messages")
      .insert({ conversation_id: conversation.id, user_id: user.id, role: "assistant", content: "", model_id: model.id, status: "partial" })
      .select("id")
      .single();
    replyId = replyRow?.id ?? randomUUID();
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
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
        dropped: ctx.dropped, toolContextCompacted, summaryIncomplete, summarized: Boolean(ctx.dropped && summary), mode: conversation.mode, courseOnly: conversation.course_only,
        attachmentIds: linked, ...(webSkipped ? { webSkipped: true } : {}),
      });

      let text = priorText;
      let shown = priorText; // what the student actually saw (if they pressed Stop)
      let usage: Usage | undefined;
      let finish:FinishReason="stop";
      const calls: ToolCall[] = [];
      let failure: ProviderError | null = null;
      try {
        const events = live
          ? ADAPTERS[provider].stream({ model, system, history: turns, maxOutput, apiKey: apiKey!, signal: AbortSignal.timeout(240_000), tools, fast: voice, cacheKey: cacheKeyFor(user.id, conversation.id) })
          : mockStream(model.label, history, ctx.dropped, allSources, conversation.mode);
        for await (const ev of events) {
          if (ev.delta) {
            // Later rounds of a tool run continue the same reply, as a new paragraph.
            const v = text && text === priorText && !/\s$/.test(text) ? `\n\n${ev.delta}` : ev.delta;
            text += v;
            if (!clientGone) shown = text;
            send({ t: "delta", v });
          }
          if (ev.toolCall && tools && calls.length < MAX_CALLS_PER_STEP) calls.push(ev.toolCall);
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
      const incomplete=finish==="length" || finish==="unknown";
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
      await supabase.from("messages").update({ content: savedText, status, ...(study?.cards.length && status==="complete" ? {study_cards:study.cards}:{}), sources: ground === "none" ? null : sources }).eq("id", replyId);
      await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversation.id);
      if (quiz?.results.length && status==="complete" && finish!=="blocked") {
        quizState = applyResults(quizState, quiz.results);
        await supabase.from("conversations").update({ quiz_state: quizState }).eq("id", conversation.id);
      }
      let remembered: Memory[] = [];
      if (personal.profile?.memory_enabled && remember.saved.length && status==="complete" && finish!=="blocked") {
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
      if (failure) send({ t: "error", code: failure.code });
      else if (wantsTools) send({ t: "tool_calls", replyId, text: text.slice(priorText.length).trim(), calls });
      else send({ t: "done", status, finishReason:finish, sources, grounding: ground, content: savedText, ...(status==="error"?{error:STUDY_WIDGET_ERROR_TEXT}:{}), ...(conversation.mode === "quiz" ? { quiz: quizState } : {}), ...(remembered.length ? { remembered } : {}) });
      try {
        controller.close();
      } catch {}
    },
  });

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
