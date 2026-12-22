import type { SupabaseClient } from "@supabase/supabase-js";
import { ADAPTIVE_MODEL_POLICY, ADAPTIVE_ORBIT, ADAPTIVE_PLANNERS, ADAPTIVE_STAGES } from "@/config/orbit";
import { getModel, PROVIDERS, type ModelOption } from "@/config/models";
import { supportsThinkingLevel } from "@/config/thinking";
import { apiKeyFor } from "@/lib/providers";
import { isProviderDisabled } from "@/lib/billing/budget";
import { updateSummary, type SummaryMessage } from "@/lib/chat/summary";
import { AdaptiveTurnAdmission, type AdaptiveTurnIdentity } from "./admission";
import { parseAdaptivePlan, type Assessment } from "./adaptive-plan";
import { parseAdaptiveRun, type AdaptiveActivity, type AdaptiveRun } from "./adaptive-contracts";
import { selectAdaptiveModel, type AdaptiveAvailability, type AdaptiveReasoning, type ModelSelection } from "./adaptive-policy";
import { orbitCall, orbitInputTokens, OrbitError, type AdaptiveCallLifecycle } from "./call";
import { contextReferences, contextTurns, directAnswerSystem, DIRECT_PLANNER_SYSTEM, type DirectContext } from "./direct-context";
import { executeTaskPlan, type ExecutionOutput, type TaskUpdate } from "./executor";

const SIMPLE: Assessment = Object.freeze({ complexity: "simple", domain: "general", ambiguity: "low", information: "sufficient", capabilities: ["text"] as const });
export async function adaptiveAvailability(live: boolean): Promise<AdaptiveAvailability> {
  const enabled = await Promise.all(PROVIDERS.map(async provider => !await isProviderDisabled(provider) && (!live || Boolean(apiKeyFor(provider)))));
  const modelIds = ADAPTIVE_MODEL_POLICY.filter(policy => {
    const model = getModel(policy.modelId); return model?.enabled && enabled[PROVIDERS.indexOf(model.provider)];
  }).map(policy => policy.modelId);
  return Object.freeze({ modelIds: Object.freeze(modelIds), disabledProviders: Object.freeze(PROVIDERS.filter((_, i) => !enabled[i])) });
}
const failureReason = (code?: string): AdaptiveActivity["reason"] => code?.includes("cancel") ? "cancelled" : code?.includes("timeout") ? "timeout" :
  code?.includes("budget") || code === "trial_expired" ? "budget_limit" : code?.includes("call_limit") ? "call_limit" :
    code?.includes("unavailable") || code === "paused" ? "unavailable" : code?.includes("invalid") || code?.includes("incomplete") ? "invalid_output" : "provider_failed";

/** One planner, then either a direct answer or a bounded checked task graph and one synthesis. */
export class AdaptiveDirectSession {
  readonly admission: AdaptiveTurnAdmission;
  readonly planner: ModelOption;
  readonly live: boolean;
  #reasoning: AdaptiveReasoning; #availability: AdaptiveAvailability;
  #activities: AdaptiveActivity[] = []; #path: "direct" | "tasks" = "direct";
  #context?: DirectContext; #answer?: ModelSelection; #missing = false;
  #execution?: ExecutionOutput;
  #emit: (event: object) => void;

  constructor(o: { identity: AdaptiveTurnIdentity; availability: AdaptiveAvailability; reasoning: AdaptiveReasoning; startedAt: number; live: boolean; emit: (event: object) => void }) {
    this.#availability = Object.freeze({ modelIds: Object.freeze([...o.availability.modelIds]), disabledProviders: Object.freeze([...o.availability.disabledProviders]) });
    this.#reasoning = o.reasoning; this.live = o.live; this.#emit = o.emit;
    try {
      this.planner = selectAdaptiveModel(SIMPLE, { ...this.#availability, modelIds: this.#availability.modelIds.filter(id => ADAPTIVE_PLANNERS.some(candidate => candidate === id)) }).model;
      // Explicit effort must have an eligible answer before buying even a cheap planner.
      selectAdaptiveModel(SIMPLE, this.#availability, o.reasoning);
    } catch { throw new OrbitError("orbit_no_capable_model"); }
    const finalModels = this.#availability.modelIds.filter(id => o.reasoning === "auto" || supportsThinkingLevel(getModel(id)!.apiModel));
    this.admission = new AdaptiveTurnAdmission(o.identity, finalModels, o.startedAt);
  }
  details(status: AdaptiveRun["status"]): AdaptiveRun {
    return parseAdaptiveRun({ version: ADAPTIVE_ORBIT.version, path: this.#path, status, requestedReasoning: this.#reasoning, activities: [...this.#activities], demo: !this.live });
  }
  #lifecycle = (event: AdaptiveCallLifecycle) => {
    const checking = ["task", "verification", "escalation"].includes(event.stage);
    const activity: AdaptiveActivity = { id: event.id, taskId: event.taskId, stage: event.stage, status: checking && event.status === "complete" ? "running" : event.status,
      reason: event.status === "failed" ? failureReason(event.code) : event.stage === "answer" ? "direct_request" : event.stage === "synthesis" ? "integration_needed" :
        event.stage === "task" ? "dependency_ready" : event.stage === "verification" ? "targeted_check" : event.stage === "escalation" ? "deficient_task" : "configured_policy",
      modelId: event.modelId, provider: event.provider, effort: event.effort, durationMs: event.durationMs };
    const at = this.#activities.findIndex(a => a.id === event.id);
    if (at < 0) this.#activities.push(activity); else this.#activities[at] = activity;
    this.#emit({ t: "adaptive_run", version: ADAPTIVE_ORBIT.version, run: this.details("running") });
  };
  failAnswer(code: string) {
    const answer = this.#activities.findLastIndex(activity => activity.stage === "answer" || activity.stage === "synthesis");
    if (answer >= 0) this.#activities[answer] = { ...this.#activities[answer], status: "failed", reason: failureReason(code) };
  }
  #updateTask = (update: TaskUpdate) => {
    const at = this.#activities.findLastIndex(activity => activity.taskId === update.taskId && activity.stage === update.stage);
    if (at >= 0) {
      if (update.preserveFailure && ["failed", "partial", "cancelled"].includes(this.#activities[at].status)) return;
      this.#activities[at] = { ...this.#activities[at], status: update.status, reason: update.reason };
    } else this.#activities.push({ id: crypto.randomUUID(), taskId: update.taskId, stage: update.stage, status: update.status,
      reason: update.reason, modelId: null, provider: null, effort: null, durationMs: 0 });
    this.#emit({ t: "adaptive_run", version: ADAPTIVE_ORBIT.version, run: this.details("running") });
  };
  #preflight(context: DirectContext) {
    const turns = contextTurns(context);
    const check = (model: ModelOption, system: string, output: number) => {
      if (orbitInputTokens(system, turns) > Math.min(ADAPTIVE_ORBIT.inputTokens, model.contextTokens - output)) throw new OrbitError("context_too_large");
    };
    check(this.planner, DIRECT_PLANNER_SYSTEM, Math.min(ADAPTIVE_STAGES.planner.output, this.planner.maxOutputTokens));
    for (const id of this.#availability.modelIds) {
      const model = getModel(id)!;
      if (this.#reasoning !== "auto" && !supportsThinkingLevel(model.apiModel)) continue;
      check(model, directAnswerSystem(model.label, context.quiz, true), Math.min(ADAPTIVE_ORBIT.finalOutputTokens, model.maxOutputTokens));
    }
  }
  async prepare(o: { context: DirectContext; supabase: SupabaseClient; dropped: SummaryMessage[]; canSummarize: boolean; summaryUpto: number | null; signal: AbortSignal }) {
    let context = o.context;
    this.#preflight(context); // reject the exact combined original data before any helper spending
    if (this.live && o.canSummarize && o.dropped.length) {
      this.#emit({ t: "stage", stage: "adaptive_summarizing" });
      const summary = await updateSummary({ supabase: o.supabase, ...this.admission.identity, provider: this.planner.provider, apiKey: apiKeyFor(this.planner.provider)!,
        existing: context.summary, existingUpto: o.summaryUpto, dropped: o.dropped,
        scope: { admission: this.admission, modelId: this.planner.id, signal: o.signal, lifecycle: this.#lifecycle } });
      context = Object.freeze({ ...context, summary }); // original request/history/sources are immutable and retained
      this.#preflight(context);
    }
    this.#context = context;
    if (!this.live) {
      this.#answer = selectAdaptiveModel(SIMPLE, this.#availability, this.#reasoning);
      this.#emit({ t: "adaptive_run", version: ADAPTIVE_ORBIT.version, run: this.details("running") });
      return;
    }
    this.#emit({ t: "stage", stage: "planning" });
    const result = await orbitCall({ ...this.admission.identity, model: this.planner, operation: "orbit_plan", adaptive: { admission: this.admission, stage: "planner" },
      system: DIRECT_PLANNER_SYSTEM, history: contextTurns(context), maxOutput: Math.min(ADAPTIVE_STAGES.planner.output, this.planner.maxOutputTokens), signal: o.signal, lifecycle: this.#lifecycle });
    let plan;
    try { plan = parseAdaptivePlan(result.text, contextReferences(context)); }
    catch {
      const last = this.#activities.findLastIndex(activity => activity.stage === "planner");
      if (last >= 0) this.#activities[last] = { ...this.#activities[last], status: "failed", reason: "invalid_output" };
      throw new OrbitError("orbit_invalid_plan");
    }
    this.#path = plan.path;
    if (plan.path === "tasks") {
      this.#execution = await executeTaskPlan({ plan, context, availability: this.#availability, reasoning: this.#reasoning, admission: this.admission,
        signal: o.signal, lifecycle: this.#lifecycle, update: this.#updateTask, stage: stage => this.#emit({ t: "stage", stage }) });
      this.#answer = this.#execution.selection;
      return;
    }
    this.#missing = plan.assessment.information === "missing";
    try { this.#answer = selectAdaptiveModel(plan.assessment, this.#availability, this.#reasoning); }
    catch { throw new OrbitError("orbit_no_capable_model"); }
  }
  get model() { if (!this.#answer) throw new OrbitError("orbit_invalid_plan"); return this.#answer.model; }
  get path() { return this.#path; }
  /** #146 PR 8c: `onReserved` runs once the answer is reserved, before it is sent (in demo, before the demo text). */
  async answer(o: { browserSignal: AbortSignal; delta: (text: string) => void; onReserved?: () => Promise<void> }) {
    if (!this.#context || !this.#answer) throw new OrbitError("orbit_invalid_plan");
    if (o.browserSignal.aborted) throw new OrbitError("orbit_cancelled");
    if (!this.live) { await o.onReserved?.(); o.delta("(Adaptive Orbit demo — no provider calls or API cost) This is a simulated direct answer. Live adaptive mode plans once, then answers directly or coordinates a bounded task plan."); return; }
    const lifetime = new AbortController();
    const abort = () => lifetime.abort(o.browserSignal.reason);
    o.browserSignal.addEventListener("abort", abort, { once: true });
    if (o.browserSignal.aborted) abort();
    const selection = this.#answer, context = this.#context;
    try {
      await orbitCall({ ...this.admission.identity, model: selection.model, operation: this.#execution ? "orbit_synthesis" : "orbit_adaptive_answer", adaptive: { admission: this.admission, stage: this.#execution ? "synthesis" : "answer" },
        thinkingLevel: selection.thinkingLevel ?? undefined, system: this.#execution?.system ?? directAnswerSystem(selection.model.label, context.quiz, this.#missing), history: this.#execution?.history ?? contextTurns(context),
        maxOutput: selection.maxOutputTokens, signal: lifetime.signal, delta: o.delta, ...(o.onReserved ? { onReserved: o.onReserved } : {}),
        lifecycle: event => {
          // Until the accounted dispatch handoff, an abort still stops/release a pending reservation.
          if (event.status === "running" && event.dispatched) o.browserSignal.removeEventListener("abort", abort);
          this.#lifecycle(event);
        } });
    } finally { o.browserSignal.removeEventListener("abort", abort); }
  }
}
