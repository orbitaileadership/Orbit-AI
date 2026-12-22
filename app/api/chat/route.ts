import { CONTEXT } from "@/config/context";
import { MAX_MESSAGE_ATTACHMENTS as MAX_ATTACHMENTS } from "@/config/files";
import { FOLDER_ACCESS, getModel, isProvider } from "@/config/models";
import { isUuid, json, requireAppUser } from "@/lib/api";
import { parseSteps, type Step } from "@/lib/folder/run";
import { CHAT_POLICY, runChatTurn, type ChatTurnBody as Body } from "@/lib/chat/turn";
import { singleAIRefusal } from "@/lib/single-ai";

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

export async function POST(request: Request): Promise<Response> {
  const startedAt = Date.now();
  const auth = await requireAppUser();
  if ("error" in auth) return auth.error;
  const { user, supabase } = auth;
  // #146 PR 10: only the four separate chats call this route (Orbit uses /api/orbit). With them switched off, every
  // body is refused here: new, continue, retry, edit, run and voice, before any chat is read or anything is counted.
  const off = singleAIRefusal();
  if (off) return off;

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

  return runChatTurn({ user, supabase, request, policy: CHAT_POLICY,
    input: { body, startedAt, provider, homeProvider, model, retry, edit, folderName, run, content, attachmentIds } });
}
