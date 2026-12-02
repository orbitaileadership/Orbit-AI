import { MODELS } from "./models";
import { ADAPTIVE_EXECUTION, ADAPTIVE_MODEL_POLICY, ADAPTIVE_PLANNERS, ADAPTIVE_STAGES, ADAPTIVE_ORBIT, ORBIT } from "./orbit";
import { THINKING_LEVELS, THINKING_MODELS } from "./thinking";

/** Proposed OFFLINE acceptance policy, frozen before any authorized live results. Not a runtime flag/profile. */
export const ORBIT_EVALUATION = Object.freeze({
  version: "orbit-evaluation-v1", profileVersion: "orbit-evidence-v1", declaredAt: "2026-12-02T00:00:00.000Z",
  ownerAcceptance: "proposed_not_accepted", minimumRepeats: 3, maximumAgeDays: 30,
  requiredEfforts: Object.freeze(["auto", ...THINKING_LEVELS] as readonly string[]),
  requiredStrata: Object.freeze(["simple", "mixed_dependency", "unavailable", "adversarial", "correction"] as readonly string[]),
  minimumHumanCoverage: 1, minimumCorrectionCoverage: 1, minimumObjectiveCoverage: 1,
  minimumObjectivePassRate: 1, minimumCorrectionPreservedRate: 1,
  maximumFailureRate: 0, maximumIncompleteRate: 0, minimumQualityDelta: 0,
  maximumCostRatio: 1, maximumP95LatencyRatio: 1.25, maximumCriticalFailures: 0,
  maxRuns: 20_000, maxAttemptsPerRun: 100, maxAnswerChars: 100_000, maxCases: 100,
});
export const ORBIT_EVALUATION_EXCLUSIONS: Readonly<Record<string, string>> = Object.freeze({
  "page-identity": "Requires actual uploaded files and retrieval; not established by offline answers.",
  "scanned-page": "Requires actual visual file input; not established by offline answers.",
  "output-limit": "Adapter/route simulation, not a prompt quality comparison.",
  "transport-end": "Adapter/route simulation, not a prompt quality comparison.",
  "tool-failure": "Existing case requires an execution-tool round unavailable in Orbit.",
  "quiz-turn": "Historical one-question rubric differs from the current whole-set course-quiz contract.",
});
export const ORBIT_EVALUATION_COHORTS = Object.freeze(["adaptive", "legacy", ...Object.values(ORBIT.candidates).map(id => `individual:${id}`)]);
/** Fingerprinted data only; never call enabled(), load keys or import accounting/provider adapters. */
export const orbitEvaluationConfiguration = () => structuredClone({
  legacy: Object.fromEntries(Object.entries(ORBIT).filter(([key]) => key !== "enabled")),
  adaptivePolicy: Object.fromEntries(Object.entries(ADAPTIVE_ORBIT).filter(([key]) => key !== "enabled")),
  modelPolicy: ADAPTIVE_MODEL_POLICY, planners: ADAPTIVE_PLANNERS, stages: ADAPTIVE_STAGES,
  thinkingLevels: THINKING_LEVELS, thinkingModels: THINKING_MODELS,
  adaptive: { version: ADAPTIVE_ORBIT.version, maxTasks: ADAPTIVE_ORBIT.maxTasks, maxDepth: ADAPTIVE_ORBIT.maxDepth,
    concurrency: ADAPTIVE_ORBIT.concurrency, maxCalls: ADAPTIVE_ORBIT.maxCalls, deadlineMs: ADAPTIVE_ORBIT.deadlineMs,
    estimateLimitMicros: ADAPTIVE_ORBIT.reservationBudgetMicros, input: ADAPTIVE_ORBIT.inputTokens, output: ADAPTIVE_ORBIT.finalOutputTokens },
  execution: ADAPTIVE_EXECUTION, legacyVersion: ORBIT.version, voters: ORBIT.voters, candidates: ORBIT.candidates,
  models: MODELS.map(({ id, provider, apiModel, enabled, inputPrice, outputPrice, cachedInputPrice, cacheWritePrice, contextTokens, maxOutputTokens }) =>
    ({ id, provider, apiModel, enabled, inputPrice, outputPrice, cachedInputPrice: cachedInputPrice ?? null, cacheWritePrice: cacheWritePrice ?? null, contextTokens, maxOutputTokens })),
});
