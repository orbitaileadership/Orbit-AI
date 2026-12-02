import { ADAPTIVE_ORBIT } from "@/config/orbit";

export const ADAPTIVE_CAPABILITIES = ["text", "reasoning"] as const;
export type AdaptiveCapability = typeof ADAPTIVE_CAPABILITIES[number];
export type Assessment = Readonly<{
  complexity: "simple" | "moderate" | "complex";
  domain: "general" | "writing" | "math" | "code" | "mixed";
  ambiguity: "low" | "high";
  information: "sufficient" | "missing";
  capabilities: readonly AdaptiveCapability[];
}>;
export type AdaptiveTask = Readonly<{
  id: string; purpose: string; dependsOn: readonly string[];
  contextIds: readonly string[]; evidenceIds: readonly string[]; assessment: Assessment;
}>;
/** Planner descriptions are untrusted proposals, never replacements for original requirements. */
export type AdaptivePlan = Readonly<{
  version: typeof ADAPTIVE_ORBIT.version; path: "direct" | "tasks";
  objective: string; deliverable: string; constraints: readonly string[];
  contextIds: readonly string[]; evidenceIds: readonly string[];
  assessment: Assessment; tasks: readonly AdaptiveTask[];
}>;
/** Server-created immutable envelope; workers' analysis must never become evidence IDs. */
export type RequirementEnvelope = Readonly<{
  originalRequest: string; corrections: readonly string[]; constraints: readonly string[];
  contextIds: readonly string[]; evidenceIds: readonly string[]; limitations: readonly string[];
}>;
export type PlanReferences = Readonly<{ contextIds: readonly string[]; evidenceIds: readonly string[] }>;

const invalid = (): never => { throw new Error("orbit_invalid_plan"); };
export function exactObject(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return invalid();
  const record = value as Record<string, unknown>;
  if (Object.keys(record).length !== keys.length || keys.some(k => !Object.hasOwn(record, k))) return invalid();
  return record;
}
export function enumValue<T extends string>(value: unknown, allowed: readonly T[]): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) return invalid();
  return value as T;
}
function text(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.length > ADAPTIVE_ORBIT.maxTextChars) return invalid();
  return value;
}
export function referenceId(value: unknown): string {
  if (typeof value !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9:_-]{0,79}$/.test(value)) return invalid();
  return value;
}
function strings(value: unknown, limit: number, parse: (v: unknown) => string): readonly string[] {
  if (!Array.isArray(value) || value.length > limit) return invalid();
  const result = value.map(parse);
  if (new Set(result).size !== result.length) return invalid();
  return Object.freeze(result);
}
function refs(value: unknown, allowed: readonly string[]): readonly string[] {
  const result = strings(value, ADAPTIVE_ORBIT.maxReferences, referenceId);
  if (result.some(id => !allowed.includes(id))) return invalid();
  return result;
}
export function parseAssessment(value: unknown): Assessment {
  const a = exactObject(value, ["complexity", "domain", "ambiguity", "information", "capabilities"]);
  const capabilities = strings(a.capabilities, ADAPTIVE_CAPABILITIES.length, v => enumValue(v, ADAPTIVE_CAPABILITIES)) as readonly AdaptiveCapability[];
  if (!capabilities.includes("text")) return invalid();
  return Object.freeze({
    complexity: enumValue(a.complexity, ["simple", "moderate", "complex"]),
    domain: enumValue(a.domain, ["general", "writing", "math", "code", "mixed"]),
    ambiguity: enumValue(a.ambiguity, ["low", "high"]),
    information: enumValue(a.information, ["sufficient", "missing"]), capabilities,
  });
}
/** Strict model-output boundary. No repair call, policy overrides or hidden legacy fallback. */
export function parseAdaptivePlan(value: unknown, owned: PlanReferences): AdaptivePlan {
  if (typeof value === "string") {
    if (value.length > ADAPTIVE_ORBIT.maxPlanChars) return invalid();
    try { value = JSON.parse(value); } catch { return invalid(); }
  }
  const p = exactObject(value, ["version", "path", "objective", "deliverable", "constraints", "contextIds", "evidenceIds", "assessment", "tasks"]);
  const path = enumValue(p.path, ["direct", "tasks"]);
  if (!Array.isArray(p.tasks) || p.tasks.length > ADAPTIVE_ORBIT.maxTasks ||
    (path === "direct" ? p.tasks.length !== 0 : p.tasks.length < 2)) return invalid();
  const tasks: AdaptiveTask[] = p.tasks.map(value => {
    const t = exactObject(value, ["id", "purpose", "dependsOn", "contextIds", "evidenceIds", "assessment"]);
    return Object.freeze({ id: referenceId(t.id), purpose: text(t.purpose),
      dependsOn: strings(t.dependsOn, ADAPTIVE_ORBIT.maxTasks - 1, referenceId),
      contextIds: refs(t.contextIds, owned.contextIds), evidenceIds: refs(t.evidenceIds, owned.evidenceIds),
      assessment: parseAssessment(t.assessment) });
  });
  const byId = new Map(tasks.map(t => [t.id, t]));
  if (byId.size !== tasks.length) return invalid();
  const visiting = new Set<string>(), depths = new Map<string, number>();
  const visit = (id: string): number => {
    if (visiting.has(id) || !byId.has(id)) return invalid();
    if (depths.has(id)) return depths.get(id)!;
    visiting.add(id);
    const depth = 1 + Math.max(0, ...byId.get(id)!.dependsOn.map(visit));
    visiting.delete(id);
    if (depth > ADAPTIVE_ORBIT.maxDepth) return invalid();
    depths.set(id, depth); return depth;
  };
  tasks.forEach(t => visit(t.id));
  // Stable dependency-first order, independent of model JSON ordering.
  tasks.sort((a, b) => depths.get(a.id)! - depths.get(b.id)! || a.id.localeCompare(b.id));
  return Object.freeze({ version: enumValue(p.version, [ADAPTIVE_ORBIT.version]), path,
    objective: text(p.objective), deliverable: text(p.deliverable),
    constraints: strings(p.constraints, ADAPTIVE_ORBIT.maxReferences, text),
    contextIds: refs(p.contextIds, owned.contextIds), evidenceIds: refs(p.evidenceIds, owned.evidenceIds),
    assessment: parseAssessment(p.assessment), tasks: Object.freeze(tasks) });
}
