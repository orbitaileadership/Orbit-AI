import { getModel } from "@/config/models";
import { ADAPTIVE_MODEL_POLICY, ADAPTIVE_ORBIT } from "@/config/orbit";
import { THINKING_LEVELS, supportsThinkingLevel, type ThinkingLevel } from "@/config/thinking";
import { enumValue, exactObject, referenceId } from "./adaptive-plan";
import type { AdaptiveReasoning } from "./adaptive-policy";

export const ACTIVITY_STAGES = ["planner", "task", "verification", "escalation", "synthesis", "answer", "summary"] as const;
export const ACTIVITY_STATUSES = ["pending", "running", "complete", "partial", "failed", "cancelled", "skipped"] as const;
export const ACTIVITY_REASONS = ["configured_policy", "direct_request", "dependency_ready", "deterministic_check_passed", "deterministic_check_failed", "targeted_check", "deficient_task", "integration_needed", "context_limit", "insufficient_information", "unavailable", "budget_limit", "call_limit", "timeout", "cancelled", "invalid_output", "dependency_failed", "provider_failed"] as const;
/** Code-only activity excludes planner prose, prompts, analysis, source text and private reasoning. */
export type AdaptiveActivity = Readonly<{
  id: string; taskId: string | null; stage: typeof ACTIVITY_STAGES[number];
  status: typeof ACTIVITY_STATUSES[number]; reason: typeof ACTIVITY_REASONS[number];
  provider: NonNullable<ReturnType<typeof getModel>>["provider"] | null;
  modelId: string | null; effort: ThinkingLevel | "provider_default" | "disabled" | null; durationMs: number;
}>;
/** Distinct from legacy Decision; not yet written to orbit_details or emitted by the route. */
export type AdaptiveRun = Readonly<{
  version: typeof ADAPTIVE_ORBIT.version; path: "direct" | "tasks";
  status: "running" | "complete" | "partial" | "failed" | "cancelled";
  requestedReasoning: AdaptiveReasoning; activities: readonly AdaptiveActivity[];
  demo?: boolean;
}>;
export type AdaptiveEvent =
  | Readonly<{ t: "adaptive_activity"; version: typeof ADAPTIVE_ORBIT.version; activity: AdaptiveActivity }>
  | Readonly<{ t: "adaptive_run"; version: typeof ADAPTIVE_ORBIT.version; run: AdaptiveRun }>;

/** Validate server-produced public activity without copying unknown fields or text. */
export function parseAdaptiveActivity(value: unknown): AdaptiveActivity {
  const a = exactObject(value, ["id", "taskId", "stage", "status", "reason", "provider", "modelId", "effort", "durationMs"]);
  const status = enumValue(a.status, ACTIVITY_STATUSES);
  const stage = enumValue(a.stage, ACTIVITY_STAGES);
  if (["task", "verification", "escalation"].includes(stage) ? a.taskId === null : a.taskId !== null) throw new Error("orbit_invalid_activity");
  const model = typeof a.modelId === "string" ? getModel(a.modelId) : undefined;
  const requiresDispatch = ["running", "complete", "partial"].includes(status);
  if (a.modelId === null ? a.provider !== null || a.effort !== null || requiresDispatch :
    !model || !ADAPTIVE_MODEL_POLICY.some(p => p.modelId === model.id) || a.provider !== model.provider ||
    ["pending", "skipped"].includes(status) ||
    !(a.effort === "provider_default" || a.effort === "disabled" || THINKING_LEVELS.some(v => v === a.effort)) ||
    (a.effort === "disabled" ? model.apiModel !== "claude-haiku-5-5" : a.effort !== "provider_default" && !supportsThinkingLevel(model.apiModel))) throw new Error("orbit_invalid_activity");
  if (!Number.isSafeInteger(a.durationMs) || (a.durationMs as number) < 0 || (a.durationMs as number) > ADAPTIVE_ORBIT.deadlineMs) throw new Error("orbit_invalid_activity");
  return Object.freeze({ id: referenceId(a.id), taskId: a.taskId === null ? null : referenceId(a.taskId),
    stage, status, reason: enumValue(a.reason, ACTIVITY_REASONS),
    provider: model?.provider ?? null, modelId: model?.id ?? null,
    effort: a.effort as AdaptiveActivity["effort"], durationMs: a.durationMs as number });
}

export function parseAdaptiveRun(value: unknown): AdaptiveRun {
  const hasDemo = Boolean(value && typeof value === "object" && Object.hasOwn(value, "demo"));
  const r = exactObject(value, ["version", "path", "status", "requestedReasoning", "activities", ...(hasDemo ? ["demo"] : [])]);
  if (hasDemo && typeof r.demo !== "boolean") throw new Error("orbit_invalid_activity");
  if (!Array.isArray(r.activities) || r.activities.length > ADAPTIVE_ORBIT.maxActivityEvents) throw new Error("orbit_invalid_activity");
  const activities = r.activities.map(parseAdaptiveActivity);
  if (new Set(activities.map(a => a.id)).size !== activities.length) throw new Error("orbit_invalid_activity");
  const path = enumValue(r.path, ["direct", "tasks"]);
  const taskIds = new Set(activities.filter(a => a.stage === "task").map(a => a.taskId));
  if (taskIds.size > ADAPTIVE_ORBIT.maxTasks ||
    activities.filter(a => a.modelId !== null).length > ADAPTIVE_ORBIT.maxCalls ||
    activities.filter(a => a.stage === "verification").length > ADAPTIVE_ORBIT.maxVerifications ||
    activities.filter(a => a.stage === "escalation").length > ADAPTIVE_ORBIT.maxEscalations ||
    (path === "direct" && activities.some(a => !["planner", "answer", "summary"].includes(a.stage))) ||
    activities.some(a => ["verification", "escalation"].includes(a.stage) && !taskIds.has(a.taskId))) throw new Error("orbit_invalid_activity");
  const status = enumValue(r.status, ["running", "complete", "partial", "failed", "cancelled"]);
  if (r.demo === true && activities.length) throw new Error("orbit_invalid_activity");
  if (status === "complete" && r.demo !== true && (!activities.some(a => ["answer", "synthesis"].includes(a.stage) && a.status === "complete") ||
    (path === "tasks" && taskIds.size < 2) ||
    activities.some((a, index) => ["pending", "running"].includes(a.status) ||
      (a.stage === "task" && a.status === "skipped") ||
      (["failed", "partial", "cancelled"].includes(a.status) &&
        !(a.taskId && activities.slice(index + 1).some(recovery => recovery.taskId === a.taskId && recovery.stage === "escalation" && recovery.status === "complete")))))) throw new Error("orbit_invalid_activity");
  return Object.freeze({ version: enumValue(r.version, [ADAPTIVE_ORBIT.version]), path, status,
    requestedReasoning: enumValue(r.requestedReasoning, ["auto", ...THINKING_LEVELS]), activities: Object.freeze(activities), ...(hasDemo ? { demo: r.demo as boolean } : {}) });
}
