import { createHash } from "node:crypto";
import { getModel } from "@/config/models";
import { ORBIT_EVALUATION as POLICY, ORBIT_EVALUATION_COHORTS, ORBIT_EVALUATION_EXCLUSIONS, orbitEvaluationConfiguration } from "@/config/orbit-evaluation";
import { THINKING_LEVELS, supportsThinkingLevel } from "@/config/thinking";
import type { QualityCase } from "./quality";

export type OrbitCase = QualityCase & { stratum: string; correction: boolean };
export type Money = { accounted: number | null; providerReported: number | null; usageEstimate: number | null; admissionEstimate: number | null; reservation: number | null };
export type EvalAttempt = { id: string; taskId: string | null; phase: string; modelId: string; provider: string; apiModel: string; effort: string;
  dispatched: boolean | null; outcome: "settled" | "released" | "uncertain" | "unknown"; startMs: number | null; endMs: number | null; money: Money };
export type OrbitObservation = { id: string; cohort: string; caseId: string; repeat: number; contextHash: string; requestedEffort: string;
  inputLimit: number; finalOutputLimit: number; configHash: string; corpusHash: string; startAt: string | null; endAt: string | null; finalFirstTokenMs: number | null;
  finish: "complete" | "partial" | "failed" | "cancelled" | "blocked" | "unknown" | "unavailable"; answer: string; path: string; taskCount: number | null; graphDepth: number | null;
  expectedAttemptIds: string[]; coverage: "complete" | "incomplete"; attempts: EvalAttempt[]; humanRubric: (0 | 1 | null)[]; humanEvidence: "none" | "synthetic" | "blind_human"; humanReviewId: string | null; correctionRetained: boolean | null; criticalFailures: number | null };
export type OrbitDataset = { version: string; protocolVersion: string; source: { id: string; evidence: "synthetic" | "imported_live"; codeRevision: string; collectorVersion: string; recordedAt: string; costBasis?: "provider_reported" | "usage_priced_estimate" | "not_available" }; runs: OrbitObservation[] };
const fail = (): never => { throw new Error("orbit_evaluation_invalid_import"); };
export function exact(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== keys.length || keys.some(k => !Object.hasOwn(value, k))) return fail();
  return value as Record<string, unknown>;
}
const str = (value: unknown, max = 160): string => typeof value === "string" && value.length > 0 && value.length <= max ? value : fail();
const id = (value: unknown) => /^[\w:.-]+$/.test(str(value)) ? value as string : fail();
const number = (value: unknown, integer = true): number => typeof value === "number" && Number.isFinite(value) && value >= 0 && (!integer || Number.isSafeInteger(value)) ? value : fail();
const nullableNumber = (value: unknown, integer = true) => value === null ? null : number(value, integer);
const choice = <T extends string>(value: unknown, choices: readonly T[]): T => choices.includes(value as T) ? value as T : fail();
const array = (value: unknown, max: number): unknown[] => Array.isArray(value) && value.length <= max ? value : fail();
const booleanOrNull = (value: unknown): boolean | null => value === null || typeof value === "boolean" ? value : fail();
export const fingerprint = (value: unknown): string => {
  const canonical = (v: unknown): string => Array.isArray(v) ? `[${v.map(canonical).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(",")}}` : JSON.stringify(v) ?? "null";
  return createHash("sha256").update(canonical(value)).digest("hex");
};
const hash = (value: unknown) => /^[a-f0-9]{64}$/.test(str(value)) ? value as string : fail();
export const configurationHash = () => fingerprint(orbitEvaluationConfiguration());
export function timestamp(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value) return fail();
  return value;
}
export function buildOrbitCorpus(base: QualityCase[], supplement: OrbitCase[]): { cases: OrbitCase[]; excluded: Readonly<Record<string, string>>; hash: string } {
  if (!Array.isArray(base) || !Array.isArray(supplement) || base.length + supplement.length > POLICY.maxCases) return fail();
  for (const c of [...base, ...supplement]) {
    if (!c || typeof c !== "object" || Object.keys(c).some(k => !["id", "category", "mode", "question", "expected", "rubric", "history", "summary", "material", "courseOnly", "setup", "stratum", "correction"].includes(k))) return fail();
    id(c.id); str(c.category); choice(c.mode, ["chat", "explain", "hints", "quiz"]); str(c.question, POLICY.maxAnswerChars); str(c.expected, POLICY.maxAnswerChars);
    array(c.rubric, 20).forEach(r => str(r, 1000));
    for (const field of ["summary", "material", "setup"] as const) if (c[field] !== undefined) str(c[field], POLICY.maxAnswerChars);
    if (c.courseOnly !== undefined && typeof c.courseOnly !== "boolean") return fail();
    if (c.history !== undefined) array(c.history, 100).forEach(raw => { const h = exact(raw, ["role", "content"]); choice(h.role, ["user", "assistant"]); str(h.content, POLICY.maxAnswerChars); });
  }
  const cases: OrbitCase[] = [...base.filter(c => !ORBIT_EVALUATION_EXCLUSIONS[c.id]).map(c => ({ ...c, stratum: c.id === "latest-correction" ? "correction" : c.id === "source-injection" ? "adversarial" : "simple", correction: c.id === "latest-correction" })), ...supplement];
  if (!cases.length || cases.length > POLICY.maxCases || new Set(cases.map(c => c.id)).size !== cases.length) return fail();
  for (const c of cases) {
    id(c.id); str(c.question, POLICY.maxAnswerChars); str(c.expected, POLICY.maxAnswerChars); str(c.category); choice(c.stratum, POLICY.requiredStrata); str(c.mode);
    if (typeof c.correction !== "boolean" || !c.rubric.length || c.rubric.length > 20) return fail(); c.rubric.forEach(r => str(r, 1000));
  }
  const snapshot = structuredClone(cases).sort((a, b) => a.id.localeCompare(b.id));
  return { cases: snapshot, excluded: ORBIT_EVALUATION_EXCLUSIONS, hash: fingerprint(snapshot) };
}
function attempt(raw: unknown): EvalAttempt {
  const a = exact(raw, ["id", "taskId", "phase", "modelId", "provider", "apiModel", "effort", "dispatched", "outcome", "startMs", "endMs", "money"]);
  const model = getModel(str(a.modelId)); if (!model || a.provider !== model.provider || a.apiModel !== model.apiModel) return fail();
  const money = exact(a.money, ["accounted", "providerReported", "usageEstimate", "admissionEstimate", "reservation"]);
  const costs = Object.fromEntries(Object.entries(money).map(([k, v]) => [k, nullableNumber(v)])) as Money;
  const startMs = nullableNumber(a.startMs, false), endMs = nullableNumber(a.endMs, false), dispatched = booleanOrNull(a.dispatched);
  if (endMs !== null && (startMs === null || endMs < startMs)) return fail();
  const outcome = choice(a.outcome, ["settled", "released", "uncertain", "unknown"]);
  if ((outcome === "released" && (dispatched !== false || costs.accounted !== 0 || (costs.providerReported !== null && costs.providerReported !== 0))) || (outcome === "settled" && dispatched !== true)) return fail();
  const phase = choice(a.phase, ["planner", "vote", "task", "verification", "escalation", "specialist", "summary", "answer", "synthesis"]), taskId = a.taskId === null ? null : id(a.taskId);
  if (["task", "verification", "escalation"].includes(phase) ? taskId === null : taskId !== null) return fail();
  const effort = choice(a.effort, [...THINKING_LEVELS, "provider_default", "disabled"]);
  if (THINKING_LEVELS.some(v => v === effort) && !supportsThinkingLevel(model.apiModel)) return fail();
  if (effort === "disabled" && model.apiModel !== "claude-haiku-5-5") return fail();
  return { id: id(a.id), taskId, phase,
    modelId: model.id, provider: model.provider, apiModel: model.apiModel, effort, dispatched, outcome, startMs, endMs, money: costs };
}
export function parseOrbitDataset(value: unknown): OrbitDataset {
  const d = exact(value, ["version", "protocolVersion", "source", "runs"]);
  const hasCostBasis = Boolean(d.source && typeof d.source === "object" && Object.hasOwn(d.source, "costBasis"));
  const source = exact(d.source, ["id", "evidence", "codeRevision", "collectorVersion", "recordedAt", ...(hasCostBasis ? ["costBasis"] : [])]);
  const runIds = new Set<string>(), attemptIds = new Set<string>();
  const runs = array(d.runs, POLICY.maxRuns).map(raw => {
    const r = exact(raw, ["id", "cohort", "caseId", "repeat", "contextHash", "requestedEffort", "inputLimit", "finalOutputLimit", "configHash", "corpusHash", "startAt", "endAt", "finalFirstTokenMs", "finish", "answer", "path", "taskCount", "graphDepth", "expectedAttemptIds", "coverage", "attempts", "humanRubric", "humanEvidence", "humanReviewId", "correctionRetained", "criticalFailures"]);
    const runId = id(r.id); if (runIds.has(runId)) return fail(); runIds.add(runId);
    const attempts = array(r.attempts, POLICY.maxAttemptsPerRun).map(attempt);
    for (const a of attempts) { if (attemptIds.has(a.id)) return fail(); attemptIds.add(a.id); }
    const expectedAttemptIds = array(r.expectedAttemptIds, POLICY.maxAttemptsPerRun).map(id);
    if (new Set(expectedAttemptIds).size !== expectedAttemptIds.length || expectedAttemptIds.length !== attempts.length || expectedAttemptIds.some(key => !attempts.some(a => a.id === key))) return fail();
    const startAt = r.startAt === null ? null : timestamp(r.startAt), endAt = r.endAt === null ? null : timestamp(r.endAt);
    const elapsed = startAt && endAt ? Date.parse(endAt) - Date.parse(startAt) : null;
    if (endAt !== null && (elapsed === null || elapsed < 0)) return fail();
    const finalFirstTokenMs = nullableNumber(r.finalFirstTokenMs, false);
    if (finalFirstTokenMs !== null && (elapsed === null || finalFirstTokenMs > elapsed || typeof r.answer !== "string" || !r.answer.length)) return fail();
    if (attempts.some(a => (a.endMs !== null && elapsed !== null && a.endMs > elapsed))) return fail();
    const cohort = choice(r.cohort, ORBIT_EVALUATION_COHORTS), path = choice(r.path, ["direct", "tasks", "legacy", "individual"]);
    if ((cohort === "adaptive" ? !["direct", "tasks"].includes(path) : cohort === "legacy" ? path !== "legacy" : path !== "individual") ||
      attempts.some(a => cohort === "adaptive" ? ["vote", "specialist"].includes(a.phase) : cohort === "legacy" ? ["planner", "task", "verification", "escalation", "synthesis"].includes(a.phase) : !["summary", "answer"].includes(a.phase))) return fail();
    const finals = attempts.filter(a => ["answer", "synthesis"].includes(a.phase));
    if (finals.length > 1 || (path !== "tasks" && finals.some(a => a.phase === "synthesis")) || (cohort.startsWith("individual:") && finals.some(a => a.modelId !== cohort.slice("individual:".length)))) return fail();
    if ((r.finish === "complete" || finalFirstTokenMs !== null || (r.finish === "partial" && typeof r.answer === "string" && r.answer.trim())) && (finals.length !== 1 || finals[0].dispatched !== true || finals[0].outcome === "released")) return fail();
    if (finalFirstTokenMs !== null && (finals.length !== 1 || (finals[0].startMs !== null && finalFirstTokenMs < finals[0].startMs!) || (finals[0].endMs !== null && finalFirstTokenMs > finals[0].endMs!))) return fail();
    if (attempts.some(a => ["verification", "escalation"].includes(a.phase) && !attempts.some(work => work.phase === "task" && work.taskId === a.taskId))) return fail();
    const repeat = number(r.repeat), inputLimit = number(r.inputLimit), finalOutputLimit = number(r.finalOutputLimit);
    if (!repeat || !inputLimit || !finalOutputLimit || typeof r.answer !== "string" || r.answer.length > POLICY.maxAnswerChars) return fail();
    const humanEvidence = choice(r.humanEvidence, ["none", "synthetic", "blind_human"]), humanReviewId = r.humanReviewId === null ? null : id(r.humanReviewId);
    const humanRubric = array(r.humanRubric, 20).map(score => score === null || score === 0 || score === 1 ? score : fail());
    if ((humanEvidence === "none" && (humanReviewId !== null || humanRubric.some(score => score !== null) || r.correctionRetained !== null || r.criticalFailures !== null)) || (humanEvidence !== "none" && humanReviewId === null) || (humanEvidence === "blind_human" && source.evidence !== "imported_live")) return fail();
    return { id: runId, cohort, caseId: id(r.caseId), repeat, contextHash: hash(r.contextHash), requestedEffort: choice(r.requestedEffort, ["auto", ...THINKING_LEVELS]), inputLimit, finalOutputLimit,
      configHash: hash(r.configHash), corpusHash: hash(r.corpusHash), startAt, endAt, finalFirstTokenMs,
      finish: choice(r.finish, ["complete", "partial", "failed", "cancelled", "blocked", "unknown", "unavailable"]), answer: r.answer, path,
      taskCount: nullableNumber(r.taskCount), graphDepth: nullableNumber(r.graphDepth), expectedAttemptIds, coverage: choice(r.coverage, ["complete", "incomplete"]), attempts,
      humanRubric, humanEvidence, humanReviewId, correctionRetained: booleanOrNull(r.correctionRetained), criticalFailures: nullableNumber(r.criticalFailures) } as OrbitObservation;
  });
  return { version: choice(d.version, ["orbit-observations-v1"]), protocolVersion: str(d.protocolVersion), source: { id: id(source.id), evidence: choice(source.evidence, ["synthetic", "imported_live"]), codeRevision: id(source.codeRevision), collectorVersion: id(source.collectorVersion), recordedAt: timestamp(source.recordedAt), costBasis: hasCostBasis ? choice<NonNullable<OrbitDataset["source"]["costBasis"]>>(source.costBasis, ["provider_reported", "usage_priced_estimate", "not_available"]) : "not_available" }, runs };
}
