import { isThinkingLevel, supportsThinkingLevel, type ThinkingLevel } from '@/config/thinking';
import { createHash } from 'node:crypto';
import { failureState } from "@/lib/billing/outcome";
import { getModel, type ModelOption } from "@/config/models";
import { ADAPTIVE_MODEL_POLICY, ADAPTIVE_ORBIT, ADAPTIVE_STAGES, ORBIT, type AdaptiveOperation, type AdaptiveStage } from "@/config/orbit";
import { adaptiveDispatchGate, isProviderDisabled, reserve, settle, type CallMetadata } from "@/lib/billing/budget";
import { costMicros, estimateTokens, reservationMicros } from "@/lib/chat/context";
import { ADAPTERS, apiKeyFor } from "@/lib/providers";
import { ProviderError, type ChatTurn, type FinishReason, type Usage } from "@/lib/providers/types";
import { AdaptiveTurnAdmission, AdmissionError, type AdmissionPermit } from "./admission";

export class OrbitError extends Error {
  constructor(public code: string, public retryableUnavailable = false) { super(code); }
}

export function orbitInputTokens(system: string, history: ChatTurn[]): number {
  return estimateTokens(system) + history.reduce((n,t) => n + estimateTokens(t.content) + 8,0);
}

/** Match direct chat's short opaque cache scope without exposing account identifiers. */
const answerCacheKey = (userId: string, conversationId: string) =>
  `orbit-${createHash('sha256').update(`${userId}:${conversationId}`).digest('base64url').slice(0, 32)}`;

type CallOptions = {
  userId: string; conversationId: string; model: ModelOption;
  thinkingLevel?: ThinkingLevel; userMessageId?: string;
  system: string; history: ChatTurn[]; maxOutput: number; signal: AbortSignal; delta?: (text: string) => void;
  // #146 PR 8c: runs once this call's reservation succeeded and before it is sent (a retry's old reply is removed only
  // then). If it throws, the reservation is released and nothing is sent.
  onReserved?: () => Promise<void>;
};
export type AdaptiveCallOptions = CallOptions & {
  operation: AdaptiveOperation; adaptive: { admission: AdaptiveTurnAdmission; stage: AdaptiveStage; taskId?: string };
  lifecycle?: (event: AdaptiveCallLifecycle) => void;
};
export type AdaptiveCallLifecycle = Readonly<{
  id: string; taskId: string | null; stage: AdaptiveStage; status: "running" | "complete" | "failed"; dispatched: boolean;
  modelId: string | null; provider: ModelOption["provider"] | null;
  effort: ThinkingLevel | "provider_default" | "disabled" | null; durationMs: number; code?: string;
}>;
type LegacyCallOptions = CallOptions & { operation: "orbit_vote" | "orbit_specialist" | "orbit_answer"; adaptive?: never };

/** Every paid phase has its own priced ledger row. Never logs prompt or output text. */
export async function orbitCall(o: LegacyCallOptions | AdaptiveCallOptions): Promise<{ text: string; finish: FinishReason }> {
  if (o.adaptive) return adaptiveCall(o);
  // Runtime boundary as well as the discriminated type: no new operation can omit admission.
  if (!["orbit_vote", "orbit_specialist", "orbit_answer"].includes(o.operation)) throw new OrbitError("orbit_admission_required");
  if (o.thinkingLevel && (o.operation !== "orbit_answer" || !supportsThinkingLevel(o.model.apiModel))) throw new OrbitError("orbit_thinking_unavailable");
  const key = apiKeyFor(o.model.provider);
  if (!key || await isProviderDisabled(o.model.provider)) throw new OrbitError("orbit_provider_unavailable");
  if (o.signal.aborted) throw new OrbitError(o.signal.reason?.name === "TimeoutError" ? "orbit_call_timeout" : "orbit_cancelled");
  const input = orbitInputTokens(o.system,o.history);
  if (input > ORBIT.inputTokens) throw new OrbitError("context_too_large");
  const id = crypto.randomUUID();
  const r = await reserve(o.userId,id,o.model.id,"text",reservationMicros(o.model,input,o.maxOutput),{
    conversationId:o.conversationId,...(o.userMessageId ? {userMessageId:o.userMessageId} : {}),provider:o.model.provider,operation:o.operation,inputEstimate:input,
  });
  if (!r.ok) throw new OrbitError(r.reason === "global_stop" ? "paused" : r.reason === "error" ? "reserve_failed" : r.reason);
  if (o.onReserved) {
    try { await o.onReserved(); }
    catch (error) { await settle(id,"released",0,undefined,"save_failed"); throw error instanceof OrbitError ? error : new OrbitError("save_failed"); }
  }
  let text = "", usage: Usage | undefined, finish: FinishReason = "unknown";
  try {
    for await (const event of ADAPTERS[o.model.provider].stream({ model:o.model,system:o.system,history:o.history,maxOutput:o.maxOutput,...(o.thinkingLevel ? {thinkingLevel:o.thinkingLevel} : {}),...(o.operation === "orbit_vote" && o.model.apiModel === "claude-haiku-5-5" ? {disableThinking:true} : {}),...(o.operation === "orbit_answer" && (o.model.provider === "openai" || o.model.provider === "anthropic") ? {cacheKey:answerCacheKey(o.userId,o.conversationId)} : {}),apiKey:key,signal:o.signal })) {
      if (event.delta) { text += event.delta; o.delta?.(event.delta); }
      if (event.usage) usage = event.usage;
      if (event.finish) finish = event.finish;
    }
  } catch (error) {
    // Classify the caller's own deadline, never arbitrary exception messages. User
    // cancellation has an AbortError reason and must not become provider exclusion.
    const timedOut = o.signal.aborted && o.signal.reason?.name === "TimeoutError" &&
      !(error instanceof ProviderError) && (error === o.signal.reason || (error instanceof Error && error.name === "AbortError"));
    // Safe operational diagnostics: never include the provider body, prompt, key or raw error message.
    console.error("[orbit] provider call failed", {
      requestId: id, provider: o.model.provider, modelId: o.model.id, operation: o.operation,
      code: timedOut ? "timeout" : error instanceof ProviderError ? error.code : "unknown",
      status: error instanceof ProviderError ? error.status : undefined,
      started: error instanceof ProviderError ? error.started : undefined,
    });
    if (usage) await settle(id,"settled",costMicros(o.model,usage),usage,"orbit_call_failed");
    else if (error instanceof ProviderError && failureState(error) === "released")
      await settle(id,"released",0,undefined,error.code);
    else await settle(id,"uncertain",0,undefined,"orbit_call_failed");
    throw new OrbitError(timedOut ? "orbit_call_timeout" : "orbit_call_failed", !timedOut && !usage && error instanceof ProviderError && error.code === "unavailable" && error.status === 503 && !error.started);
  }
  if (usage) await settle(id,"settled",costMicros(o.model,usage),usage,undefined,{finishReason:finish});
  else await settle(id,"uncertain",0,undefined,"no_usage");
  if (finish !== "stop" || !text.trim()) throw new OrbitError("orbit_incomplete_response");
  return { text,finish };
}

/** Scoped adaptive branch; legacy dispatch/settlement above stays byte-for-byte compatible. */
async function adaptiveCall(o: AdaptiveCallOptions): Promise<{ text: string; finish: FinishReason }> {
  const { admission, stage, taskId } = o.adaptive;
  const policy = Object.hasOwn(ADAPTIVE_STAGES, stage) ? ADAPTIVE_STAGES[stage] : undefined;
  const registryModel = getModel(o.model.id);
  if (!(admission instanceof AdaptiveTurnAdmission) || !policy || o.operation !== policy.operation) throw new OrbitError("orbit_admission_required");
  if (["task", "verification", "escalation"].includes(stage) ?
    typeof o.adaptive.taskId !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9:_-]{0,79}$/.test(o.adaptive.taskId) : o.adaptive.taskId !== undefined) throw new OrbitError("orbit_admission_required");
  const identity = admission.identity;
  if (identity.userId !== o.userId || identity.conversationId !== o.conversationId || identity.userMessageId !== o.userMessageId) throw new OrbitError("orbit_admission_required");
  // Dispatch exactly the request priced below, even if its caller mutates options during an await.
  const system = o.system, maxOutput = o.maxOutput, thinkingLevel = o.thinkingLevel, delta = o.delta, signal = o.signal, lifecycle = o.lifecycle, onReserved = o.onReserved;
  const history = o.history.map(turn => Object.freeze({ role: turn.role, content: turn.content }));
  Object.freeze(history);
  if (!registryModel?.enabled || !ADAPTIVE_MODEL_POLICY.some(p => p.modelId === registryModel.id)) throw new OrbitError("orbit_provider_unavailable");
  // Never trust caller-supplied prices/provider/API IDs; use one immutable registry snapshot.
  const model = Object.freeze({ ...registryModel });
  if (thinkingLevel !== undefined && (!isThinkingLevel(thinkingLevel) || !supportsThinkingLevel(model.apiModel))) throw new OrbitError("orbit_thinking_unavailable");
  if (!Number.isSafeInteger(maxOutput) || maxOutput <= 0 || maxOutput > Math.min(policy.output, model.maxOutputTokens, ADAPTIVE_ORBIT.finalOutputTokens)) throw new OrbitError("orbit_output_limit");
  if (o.history.some(t => t.images?.length || t.documents?.length || t.videos?.length || t.toolCalls?.length || t.toolResults?.length)) throw new OrbitError("orbit_capability_unavailable");
  const input = orbitInputTokens(system, history);
  if (input > Math.min(ADAPTIVE_ORBIT.inputTokens, model.contextTokens - maxOutput)) throw new OrbitError("context_too_large");
  const bound = reservationMicros(model, input, maxOutput);
  let permit: AdmissionPermit;
  try { permit = admission.admit(stage, model.id, bound, signal); }
  catch (error) { throw error instanceof AdmissionError ? new OrbitError(error.code) : error; }
  const id = crypto.randomUUID();
  const disableThinking = !thinkingLevel && model.apiModel === "claude-haiku-5-5" && ["planner", "summary"].includes(stage);
  const metadata: CallMetadata = { conversationId: o.conversationId, userMessageId: o.userMessageId,
    parentRequestId: identity.turnId, provider: model.provider, apiModel: model.apiModel,
    operation: policy.operation, adaptiveStage: stage, adaptiveTaskId: taskId, inputEstimate: input,
    effort: thinkingLevel ?? (disableThinking ? "disabled" : "provider_default"), dispatched: false };
  let reserveAttempted = false, reserveKnown = false, reserved = false, dispatched = false, settlementAttempted = false;
  let text = "", usage: Usage | undefined, finish: FinishReason = "unknown", actual: number | undefined, observedStream = false;
  const startedAt = Date.now();
  const notify = (status: AdaptiveCallLifecycle["status"], code?: string) => {
    try { lifecycle?.(Object.freeze({ id, taskId: taskId ?? null, stage, status, dispatched, modelId: dispatched ? model.id : null, provider: dispatched ? model.provider : null,
      effort: dispatched ? metadata.effort! : null, durationMs: Math.max(0, Math.min(ADAPTIVE_ORBIT.deadlineMs, Date.now() - startedAt)), ...(code ? { code } : {}) })); }
    catch { /* Telemetry must not interrupt reservation/dispatch/reconciliation. */ }
  };
  const gate = async () => {
    const result = await adaptiveDispatchGate(model.provider);
    if (result !== "ok") throw new OrbitError(result);
    if (!apiKeyFor(model.provider) || !getModel(model.id)?.enabled) throw new OrbitError("orbit_provider_unavailable");
    if (permit.signal.aborted) throw new OrbitError(permit.signal.reason?.name === "TimeoutError" ? "orbit_call_timeout" : "orbit_cancelled");
  };
  try {
    await gate();
    reserveAttempted = true;
    const r = await reserve(identity.userId, id, model.id, "text", bound, metadata);
    reserveKnown = true;
    if (!r.ok) throw new OrbitError(r.reason === "global_stop" ? "paused" : r.reason === "error" ? "reserve_failed" : r.reason);
    reserved = true;
    await gate();
    // #146 PR 8c (review round 1, problem 4): the retry swap runs only after the last gate, immediately before dispatch,
    // so a gate refusal (paused, no key, Stop, timeout) leaves the old reply as it was. A throw here is caught below:
    // reserved and not dispatched, so the reservation is released.
    if (onReserved) await onReserved();
    permit.dispatch(); dispatched = true;
    // Synchronous handoff: final callers can detach browser cancellation at this exact boundary.
    notify("running");
    // No cacheKey/fast: adapters' optional-setting HTTP400 retries must not hide an attempt.
    for await (const event of ADAPTERS[model.provider].stream({ model, system, history,
      maxOutput, apiKey: apiKeyFor(model.provider)!, signal: permit.signal,
      ...(thinkingLevel ? { thinkingLevel } : {}), ...(disableThinking ? { disableThinking: true } : {}) })) {
      if (event.delta !== undefined || event.usage !== undefined || event.finish !== undefined || event.toolCall !== undefined) observedStream = true;
      if (event.usage) { usage = event.usage; permit.observeCost(costMicros(model, usage)); }
      if (event.finish) finish = event.finish;
      if (event.delta) { text += event.delta; delta?.(event.delta); }
    }
    actual = usage ? costMicros(model, usage) : undefined;
    settlementAttempted = true;
    await settle(id, usage ? "settled" : "uncertain", actual ?? 0, usage, usage ? undefined : "no_usage", { ...metadata, dispatched, finishReason: finish });
    // Drain/reconcile a dispatched attempt, but never declare cancelled or expired work complete.
    permit.check();
    if (finish !== "stop" || !text.trim()) throw new OrbitError("orbit_incomplete_response");
    notify("complete");
    return { text, finish };
  } catch (error) {
    if (!settlementAttempted && (reserved || (reserveAttempted && !reserveKnown))) {
      actual = usage ? costMicros(model, usage) : undefined;
      const state = !dispatched ? reserved ? "released" : "uncertain" : usage ? "settled" : observedStream ? "uncertain" : failureState(error);
      settlementAttempted = true;
      try { await settle(id, state, actual ?? 0, usage, !dispatched ? "adaptive_predispatch" : "orbit_call_failed", { ...metadata, dispatched, finishReason: finish }); }
      catch { /* A failed settlement keeps the existing conservative reserved row. */ }
    }
    if (error instanceof OrbitError) { notify("failed", error.code); throw error; }
    if (error instanceof AdmissionError) {
      const code = error.code === "orbit_turn_timeout" && permit.signal.aborted && permit.signal.reason?.name === "TimeoutError" ? "orbit_call_timeout" : error.code;
      notify("failed", code); throw new OrbitError(code);
    }
    const timedOut = permit.signal.aborted && permit.signal.reason?.name === "TimeoutError" && !(error instanceof ProviderError);
    // Fixed codes only; no raw exception, provider response, prompt or credentials.
    console.error("[orbit] adaptive call failed", { requestId: id, provider: model.provider, modelId: model.id, operation: policy.operation,
      code: timedOut ? "timeout" : error instanceof ProviderError ? error.code : "unknown", dispatched });
    const cancelled = permit.signal.aborted && permit.signal.reason?.name !== "TimeoutError" && !(error instanceof ProviderError) &&
      (error === permit.signal.reason || (error instanceof Error && error.name === "AbortError"));
    const code = !reserveKnown && reserveAttempted ? "reserve_failed" : timedOut ? "orbit_call_timeout" : cancelled ? "orbit_cancelled" : "orbit_call_failed";
    notify("failed", code); throw new OrbitError(code);
  } finally { permit.finish(actual); }
}
