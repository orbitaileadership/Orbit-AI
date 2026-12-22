import { CHAT_TITLE_MAX_CHARS } from "@/config/context";
import { getModel } from "@/config/models";
import { dbError, isUuid, json, requireAppUser } from "@/lib/api";
import { ownedCourseEvidenceFiles } from "@/lib/courses/evidence";
import { readAllMessages } from "@/lib/chat/history-pages";
import { singleAIRefusal } from "@/lib/single-ai";

// GET    /api/conversations/:id → messages (generated images come back as short-lived signed URLs)
// PATCH  /api/conversations/:id { title?, projectId?, modelId? }
// DELETE /api/conversations/:id
export async function GET(_: Request, ctx: RouteContext<"/api/conversations/[id]">) {
  const auth = await requireAppUser();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  if (!isUuid(id)) return json({ error: "not_found" }, 404);

  // The owner filter backs up RLS, as PATCH and DELETE do (#146 PR 8d: Orbit's whole-chat export loads through here).
  const { data: conv } = await auth.supabase.from("conversations").select("id, mode, course_only, summary, summary_upto, study_config").eq("id", id).eq("user_id", auth.user.id).maybeSingle();
  if (!conv) return json({ error: "not_found" }, 404);
  const { data: q } = await auth.supabase.from("conversations").select("quiz_state").eq("id", id).maybeSingle(); // migration 0006
  const cols = "id, seq, role, kind, content, image_path, model_id, status, attachment_ids, sources";
  // Every saved message, page by page and owner-filtered (lib/chat/history-pages.ts): a plain read stops at the
  // database's 1,000-row reply, and reopen and export must show the whole chat. A failed page fails the whole load.
  const load = (extra: string) => readAllMessages<Record<string, unknown> & { seq: number }>(auth.supabase, id, auth.user.id, cols + extra);
  // tool_log arrives with migration 0004; chats still load if it hasn't been run yet. Only a missing-column error
  // (Postgres 42703, PostgREST PGRST204, as app/api/files/route.ts checks) reads again without it: any other failure
  // (a timeout on one page) is load_failed, never a 200 with every reply's activity silently dropped.
  let { data: rows, error } = await load(", tool_log");
  if (error?.code === "42703" || error?.code === "PGRST204") ({ data: rows, error } = await load(""));
  if (error) return dbError(error, "load_failed");

  const paths = (rows ?? []).filter((m) => m.image_path).map((m) => m.image_path as string);
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await auth.supabase.storage.from("generated").createSignedUrls(paths, 60 * 60);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }

  // Attachment chips (name, type, status) for each student message.
  const fileIds = [...new Set((rows ?? []).flatMap((m) => (m.attachment_ids as string[] | null) ?? []))];
  const files = new Map<string, { id: string; name: string; kind: string; status: string; error: string | null; project_id: string | null }>();
  if (fileIds.length) {
    const { data: f } = await auth.supabase.from("files").select("id, name, kind, status, error, project_id").in("id", fileIds);
    for (const x of f ?? []) files.set(x.id, x);
  }

  return json({
    mode: conv.mode,
    quizStartReady: conv.mode === "quiz" && (conv.study_config as { start_state?: string } | null)?.start_state === "ready",
    courseOnly: conv.course_only,
    summarized: Boolean(conv.summary),
    // Never imply that an old partial summary covers everything after reopening.
    summaryIncomplete: Boolean(conv.summary && conv.summary_upto==null),
    quiz: q?.quiz_state ?? null,
    messages: (rows ?? []).map((m) => ({
      id: m.id,
      role: m.role,
      kind: m.kind,
      content: m.content,
      imageUrl: m.image_path ? urls.get(m.image_path as string) ?? null : undefined,
      modelId: m.model_id ?? undefined,
      status: m.status,
      attachments: ((m.attachment_ids as string[] | null) ?? []).map((fid) => files.get(fid)).filter(Boolean),
      sources: m.sources ?? undefined,
      toolLog: m.tool_log ?? undefined,
    })),
  });
}

export async function PATCH(request: Request, ctx: RouteContext<"/api/conversations/[id]">) {
  const auth = await requireAppUser();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  if (!isUuid(id)) return json({ error: "not_found" }, 404);
  const body = await request.json().catch(() => null) as { title?: unknown; projectId?: unknown; modelId?: unknown; archived?: unknown } | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "bad_request" }, 400);
  // #146 PR 10: choosing a model is a four-chat control (Orbit never sends modelId). With them switched off it is
  // refused before the chat is looked up; renaming, moving and archiving old chats still work.
  if (body.modelId !== undefined) { const off = singleAIRefusal(); if (off) return off; }

  const patch: Record<string, unknown> = {};
  if (body.archived !== undefined) {
    if (typeof body.archived !== "boolean") return json({ error: "bad_request" }, 400);
    patch.archived = body.archived;
    // Restored chats return to Recents even when their old date is outside the list limit.
    if (!body.archived) patch.updated_at = new Date().toISOString();
  }
  if (typeof body.title === "string" && body.title.trim()) patch.title = body.title.trim().slice(0, CHAT_TITLE_MAX_CHARS);
  if (body.projectId === null || isUuid(body.projectId)) {
    // Another student's folder or course (or a missing one) is "not found"; RLS stays as the backstop.
    if (body.projectId) {
      const owned = await auth.supabase.from("projects").select("id").eq("id", body.projectId).eq("user_id", auth.user.id).maybeSingle();
      if (owned.error) return dbError(owned.error, "load_failed");
      if (!owned.data) return json({ error: "not_found" }, 404);
    }
    patch.project_id = body.projectId;
    // A deliberate move to a course clears the old section context. The database
    // trigger sets it again when the destination is a section folder.
    patch.section_folder_id = null;
  }
  if (typeof body.modelId === "string") {
    const { data: conv } = await auth.supabase.from("conversations").select("provider").eq("id", id).maybeSingle();
    const model = getModel(body.modelId);
    if (!conv || !model || !model.enabled) return json({ error: "unknown_model" }, 400);
    patch.model_id = model.id;
  }
  if (!Object.keys(patch).length) return json({ error: "bad_request" }, 400);

  // RLS also checks that a project belongs to this user and the same app.
  const { data, error } = await auth.supabase.from("conversations").update(patch).eq("id", id).eq("user_id", auth.user.id).select("id").maybeSingle();
  if (error) return dbError(error, "save_failed", 400);
  if (!data) return json({ error: "not_found" }, 404);
  return json({ ok: true, ...(patch.updated_at ? { updatedAt: patch.updated_at } : {}) });
}

export async function DELETE(_: Request, ctx: RouteContext<"/api/conversations/[id]">) {
  const auth = await requireAppUser();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  if (!isUuid(id)) return json({ error: "not_found" }, 404);
  const conversation = await auth.supabase.from("conversations").select("id").eq("id", id).eq("user_id", auth.user.id).maybeSingle();
  if (conversation.error) return dbError(conversation.error, "load_failed");
  if (!conversation.data) return json({ error: "not_found" }, 404);
  const { data: files, error: fileError, count } = await auth.supabase.from("files").select("id,storage_path,project_id", { count: "exact" }).eq("conversation_id", id).eq("user_id", auth.user.id);
  if (fileError) return dbError(fileError, "load_failed");
  if (count != null && count > (files?.length ?? 0)) return json({ error: "load_failed" }, 500);
  try {
    const evidence = files?.length ? await ownedCourseEvidenceFiles(auth.supabase, auth.user.id) : new Set<string>();
    // Saving an attachment to a course/folder gives it a life beyond the original chat.
    const keep = (files ?? []).filter(f => f.project_id || evidence.has(f.id));
    if (keep.length) {
      const detached = await auth.supabase.from("files").update({ conversation_id: null }).in("id", keep.map(f => f.id)).eq("conversation_id", id).eq("user_id", auth.user.id);
      if (detached.error) return dbError(detached.error, "delete_failed");
    }
    const disposable = (files ?? []).filter(f => !f.project_id && !evidence.has(f.id));
    if (disposable.length) {
      const removed = await auth.supabase.storage.from("uploads").remove(disposable.map(f => f.storage_path as string));
      if (removed.error) return json({ error: "delete_failed" }, 500);
    }
  } catch { return json({ error: "load_failed" }, 500); }
  const { error } = await auth.supabase.from("conversations").delete().eq("id", id).eq("user_id", auth.user.id);
  if (error) return json({ error: "delete_failed" }, 500);
  return json({ ok: true });
}
