import { randomUUID } from "node:crypto";
import { IMAGE_MODELS } from "@/config/models";
import { ORBIT, ORBIT_IMAGES } from "@/config/orbit";
import { isUuid, json, type requireAppUser } from "@/lib/api";
import { failureState } from "@/lib/billing/outcome";
import { isProviderDisabled, overRateLimit, reserve, settle } from "@/lib/billing/budget";
import { ADAPTERS, apiKeyFor, isLive } from "@/lib/providers";
import { ProviderError, type GeneratedImage } from "@/lib/providers/types";
import { createAdminClient } from "@/lib/supabase/admin";

type Auth = Exclude<Awaited<ReturnType<typeof requireAppUser>>, { error: Response }>;
export type OrbitImageBody = { orbit?: unknown; provider?: unknown; prompt?: unknown; conversationId?: unknown; projectId?: unknown };

/**
 * #146 PR 9a: POST /api/images { orbit: true, prompt, conversationId? | projectId? }.
 * Only the student's explicit Tools → "Create image" sends this. The server picks the image model (ORBIT_IMAGES, always
 * OpenAI) and never tries another provider. Every refusal (flag off, bad body, a provider other than OpenAI, OpenAI not
 * set up or paused, a chat that isn't the student's Orbit chat, a quiz chat, another student's course, the rate limit,
 * another Orbit turn running, the allowance) comes before anything is written. The one paid call goes through
 * reserve → generate → settle, and reserving happens before the chat or prompt is saved, so a refused image leaves
 * nothing behind. Not part of a tool turn, so not counted in its $0.15 / 8 calls. Prompts and image data are never logged.
 */
export async function orbitImage(auth: Auth, body: OrbitImageBody): Promise<Response> {
  const { user, supabase } = auth;
  if (!ORBIT.enabled()) return json({ error: "orbit_not_enabled" }, 503);
  const provider = ORBIT_IMAGES.provider;
  // The browser doesn't choose: no provider, or OpenAI's own id. Anything else is refused, never honoured.
  if (body.provider !== undefined && body.provider !== provider) return json({ error: "bad_request" }, 400);
  if ((body.conversationId !== undefined && !isUuid(body.conversationId)) || (body.projectId !== undefined && !isUuid(body.projectId))) return json({ error: "bad_request" }, 400);
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) return json({ error: "empty_message" }, 400);
  // Never cut silently: a longer description is refused before anything is reserved or saved (the box keeps it).
  if (prompt.length > ORBIT_IMAGES.maxPrompt) return json({ error: "too_long" }, 400);
  const imageModel = IMAGE_MODELS[provider];
  const live = isLive();
  // Live: OpenAI must be set up, priced and not paused. Otherwise nothing is reserved and no other provider is tried.
  const apiKey = live ? apiKeyFor(provider) : null;
  if (!imageModel || (live && (!apiKey || imageModel.pricePerImage == null))) return json({ error: "not_configured" }, 503);
  if (live && await isProviderDisabled(provider)) return json({ error: "provider_disabled" }, 503);

  // Ownership: an existing chat must be this student's Orbit chat (checked by user_id, not only RLS), and not a quiz.
  let existing: { id: string; title: string } | null = null;
  if (isUuid(body.conversationId)) {
    const owned = await supabase.from("conversations").select("id,title,mode").eq("id", body.conversationId).eq("user_id", user.id).eq("orbit_mode", true).maybeSingle();
    if (owned.error) return json({ error: "load_failed" }, 500);
    if (!owned.data) return json({ error: "not_found" }, 404);
    if (owned.data.mode === "quiz") return json({ error: "image_quiz_chat" }, 409);
    existing = { id: owned.data.id, title: owned.data.title };
  }
  const projectId = !existing && isUuid(body.projectId) ? body.projectId : null;
  if (projectId) {
    const course = await supabase.from("projects").select("id").eq("id", projectId).eq("user_id", user.id).maybeSingle();
    if (course.error) return json({ error: "load_failed" }, 500);
    if (!course.data) return json({ error: "course_unavailable" }, 404);
  }
  if (await overRateLimit(user.id)) return json({ error: "rate_limited" }, 429);

  // One Orbit reply at a time on the account (the same lease as Orbit answers), so an image and an answer never interleave.
  const leaseId = randomUUID(), admin = createAdminClient();
  const { data: claimed, error: claimError } = await admin.rpc("claim_orbit_turn", { p_user_id: user.id, p_request_id: leaseId });
  if (claimError) return json({ error: "reserve_failed" }, 503);
  if (!claimed) return json({ error: "orbit_busy" }, 409);
  try {
    const conversationId = existing?.id ?? randomUUID();
    const requestId = randomUUID();
    const price = live ? Math.ceil(imageModel.pricePerImage! * 1_000_000) : 0;
    if (live) {
      // A new chat isn't saved yet, and reserve_budget_v2 refuses a conversationId the student doesn't own, so the
      // ledger row is linked to the chat only when it already exists. settle records the new chat's id in the row's metadata.
      const r = await reserve(user.id, requestId, imageModel.apiModel, "image", price, { provider, operation: "image", unitCostUsdMicros: price, ...(existing ? { conversationId: existing.id } : {}), apiModel: imageModel.apiModel, unitType: "image", units: 1, costBasis: "estimated" });
      if (!r.ok) {
        const code = r.reason === "global_stop" ? "paused" : r.reason === "budget" ? "budget" : "reserve_failed";
        return json({ error: code }, code === "budget" ? 402 : 503);
      }
    }
    // Reserved (or demo): now save the chat and the student's description. A failed save releases the reservation and
    // answers save_failed: nothing was made or charged.
    const release = async () => { if (live) await settle(requestId, "released", 0, undefined, "save_failed"); };
    let conversation = existing;
    if (!conversation) {
      const created = await supabase.from("conversations")
        .insert({ id: conversationId, user_id: user.id, provider: "openai", model_id: "openai-default", orbit_mode: true, project_id: projectId, title: prompt.slice(0, 60) })
        .select("id,title").single();
      if (created.error || !created.data) { await release(); return json({ error: "save_failed" }, 500); }
      conversation = created.data as { id: string; title: string };
    }
    const userMsg = await supabase.from("messages").insert({ conversation_id: conversation.id, user_id: user.id, role: "user", content: prompt }).select("id").single();
    if (userMsg.error || !userMsg.data) { await release(); return json({ error: "save_failed" }, 500); }
    await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversation.id);
    const base = { conversationId: conversation.id, title: conversation.title, userMessageId: userMsg.data.id };
    const modelId = `${provider}-image`;

    // Demo mode: no provider call, no cost. The note says plainly that it's a demo.
    if (!live) {
      const note = `(${imageModel.label} demo) An image of "${prompt.slice(0, 120)}" would appear here once LIVE_MODELS=on and the API key is set.`;
      const { data: reply } = await supabase.from("messages")
        .insert({ conversation_id: conversation.id, user_id: user.id, role: "assistant", content: note, model_id: modelId }).select("id").single();
      return json({ ...base, message: { id: reply?.id ?? randomUUID(), role: "assistant", kind: "text", content: note, model_id: modelId, status: "complete", demo: true } });
    }

    let generated: GeneratedImage;
    try {
      generated = await ADAPTERS[provider].generateImage!({ model: imageModel, prompt, apiKey: apiKey!, signal: AbortSignal.timeout(110_000) });
    } catch (e) {
      const err = e instanceof ProviderError ? e : new ProviderError("unknown");
      await settle(requestId, failureState(e), 0, undefined, err.code, { conversationId: conversation.id });
      return json({ ...base, error: err.code }, 502);
    }
    // Generated (and billed by the provider) from here on.
    await settle(requestId, "settled", price, undefined, undefined, {
      conversationId: conversation.id, costBasis: generated.costUsdMicros != null ? "provider_reported" : "estimated",
      providerRequestId: generated.providerRequestId, providerCostUsdMicros: generated.costUsdMicros, costInUsdTicks: generated.costInUsdTicks,
    });
    const ext = generated.mime.includes("jpeg") ? "jpg" : generated.mime.includes("webp") ? "webp" : "png";
    const path = `${user.id}/${randomUUID()}.${ext}`;
    const { error: upErr } = await admin.storage.from("generated").upload(path, generated.bytes, { contentType: generated.mime });
    // Made and paid for, but not saved: say so (image_not_saved), never "save_failed", which means nothing was made.
    if (upErr) return json({ ...base, error: "image_not_saved" }, 500);
    const { data: reply, error: replyError } = await supabase.from("messages")
      .insert({ conversation_id: conversation.id, user_id: user.id, role: "assistant", kind: "image", image_path: path, content: prompt, model_id: modelId }).select("id").single();
    if (replyError || !reply) return json({ ...base, error: "image_not_saved" }, 500);
    const { data: signed } = await supabase.storage.from("generated").createSignedUrl(path, 60 * 60);
    return json({ ...base, message: { id: reply.id, role: "assistant", kind: "image", content: prompt, imageUrl: signed?.signedUrl ?? null, model_id: modelId, status: "complete" } });
  } finally {
    await admin.rpc("release_orbit_turn", { p_user_id: user.id, p_request_id: leaseId });
  }
}
