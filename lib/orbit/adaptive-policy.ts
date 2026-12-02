import { getModel, type ModelOption, type ProviderId } from "@/config/models";
import { ADAPTIVE_MODEL_POLICY, ADAPTIVE_ORBIT } from "@/config/orbit";
import { isThinkingLevel, supportsThinkingLevel, type ThinkingLevel } from "@/config/thinking";
import { parseAssessment, type Assessment } from "./adaptive-plan";

export type AdaptiveReasoning = "auto" | ThinkingLevel;
export type ModelSelection = Readonly<{
  model: ModelOption; thinkingLevel: ThinkingLevel | null;
  reasoningReason: "explicit_effort" | "auto_effort" | "auto_provider_default";
  selectionReason: "configured_policy"; policyBasis: "configured_prior";
  inputTokens: number; maxOutputTokens: number;
}>;
/** Supplied by the server; a planner cannot claim keys, account eligibility or availability. */
export type AdaptiveAvailability = Readonly<{
  modelIds: readonly string[]; disabledProviders: readonly ProviderId[];
}>;

/** Pure pre-dispatch selection only; every actual call must recheck current kill switches. */
export function selectAdaptiveModel(assessment: Assessment, availability: AdaptiveAvailability, reasoning: AdaptiveReasoning = "auto"): ModelSelection {
  const task = parseAssessment(assessment);
  if (reasoning !== "auto" && !isThinkingLevel(reasoning)) throw new Error("orbit_invalid_reasoning");
  const advanced = task.complexity !== "simple" || task.ambiguity === "high" || task.information === "missing" || task.capabilities.includes("reasoning");
  const eligible = ADAPTIVE_MODEL_POLICY.flatMap(policy => {
    const model = getModel(policy.modelId);
    if (!model?.enabled || !availability.modelIds.includes(model.id) || availability.disabledProviders.includes(model.provider) ||
      (advanced && policy.floor !== "advanced") ||
      ((reasoning !== "auto" || task.capabilities.includes("reasoning")) && !supportsThinkingLevel(model.apiModel))) return [];
    return [{ policy, model }];
  });
  if (!eligible.length) throw new Error("orbit_no_capable_model");
  // Capability floor precedes policy ranking. Simple tasks prefer the basic tier;
  // within that tier quality/cost/latency are configured priors, never measurements.
  eligible.sort((a, b) => (advanced ? 0 : Number(a.policy.floor === "advanced") - Number(b.policy.floor === "advanced")) ||
    b.policy.qualityPrior - a.policy.qualityPrior ||
    (a.model.inputPrice * ADAPTIVE_ORBIT.inputTokens + a.model.outputPrice * ADAPTIVE_ORBIT.finalOutputTokens) -
    (b.model.inputPrice * ADAPTIVE_ORBIT.inputTokens + b.model.outputPrice * ADAPTIVE_ORBIT.finalOutputTokens) ||
    a.policy.latencyPrior - b.policy.latencyPrior || a.model.id.localeCompare(b.model.id));
  const model = eligible[0].model;
  const thinkingLevel = reasoning !== "auto" ? reasoning : supportsThinkingLevel(model.apiModel) ?
    task.complexity === "complex" || task.ambiguity === "high" ? "high" : task.complexity === "moderate" ? "medium" : "low" : null;
  const maxOutputTokens = Math.min(ADAPTIVE_ORBIT.finalOutputTokens, model.maxOutputTokens);
  const inputTokens = Math.min(ADAPTIVE_ORBIT.inputTokens, model.contextTokens - maxOutputTokens);
  if (inputTokens <= 0 || maxOutputTokens <= 0) throw new Error("orbit_no_capable_model");
  return Object.freeze({ model, thinkingLevel, reasoningReason: reasoning !== "auto" ? "explicit_effort" : thinkingLevel ? "auto_effort" : "auto_provider_default",
    selectionReason: "configured_policy", policyBasis: "configured_prior", inputTokens, maxOutputTokens });
}
